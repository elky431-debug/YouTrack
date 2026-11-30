'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/session';
import { clearCatalogCache } from '@/lib/catalog';
import { addWatchedChannels } from '@/lib/channels';
import { getRepo } from '@/lib/db';
import { isNiche } from '@/lib/competitors';
import { toMarket } from '@/lib/markets';
import { discoverChannels } from '@/lib/jobs/discover';
import { enrichAllMarkets } from '@/lib/jobs/enrich-amazon';
import { tick } from '@/lib/jobs/refresh';
import { setDailyCap } from '@/lib/nexscope-budget';
import { DEFAULT_COMMISSION_RATES, parseRate, RATE_KEYS, setCommissionRates } from '@/lib/commission';
import { DEFAULT_PROHIBITED_FR_RULES, DEFAULT_SENSITIVE_RULES, parseSensitiveRules, setProhibitedRules, setSensitiveRules } from '@/lib/sensitive';

export interface AdminState {
  status: 'idle' | 'ok' | 'error';
  message?: string;
}

export async function addChannels(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  const lines = String(formData.get('channels') ?? '').split(/\r?\n/).slice(0, 1000);
  const market = toMarket(formData.get('pays'));
  try {
    const r = await addWatchedChannels(getRepo(), lines, market);
    clearCatalogCache();
    revalidatePath('/admin');
    return {
      status: r.invalid.length && !r.added ? 'error' : 'ok',
      message: `${r.added} ajoutée${r.added > 1 ? 's' : ''}, ${r.already} déjà surveillée${r.already > 1 ? 's' : ''}${r.invalid.length ? `, ${r.invalid.length} illisible${r.invalid.length > 1 ? 's' : ''} : ${r.invalid.slice(0, 5).join(' · ')}` : ''}.`,
    };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Ajout impossible.' };
  }
}

export async function setWatched(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const watched = formData.get('watched') === '1';
  if (id) await getRepo().updateChannel(id, { watched, ...(watched ? { source: 'admin' as const } : {}) });
  clearCatalogCache();
  revalidatePath('/admin');
}

export async function runRefresh(): Promise<void> {
  await requireAdmin();
  await tick({ force: true });
  clearCatalogCache();
  revalidatePath('/admin');
}

export async function pollRefresh(): Promise<void> {
  await requireAdmin();
  await tick();
  clearCatalogCache();
  revalidatePath('/admin');
}

export async function saveNexscopeCap(formData: FormData) {
  await requireAdmin();
  const value = Number(String(formData.get('cap') ?? '').replace(/\s/g, ''));
  if (Number.isFinite(value) && value >= 0) await setDailyCap(getRepo(), value, toMarket(formData.get('pays')));
  revalidatePath('/admin');
}

/** Taux de commission par catégorie d'un marché (gain estimé par vente) ; « Revenir aux taux de départ » les remet. */
export async function saveCommissionRates(formData: FormData) {
  await requireAdmin();
  const market = toMarket(formData.get('pays'));
  const rates: Record<string, number> = {};
  if (formData.get('reset') === '1') Object.assign(rates, DEFAULT_COMMISSION_RATES[market]);
  else
    for (const k of RATE_KEYS) {
      const v = parseRate(formData.get(`taux:${k}`));
      if (v !== null) rates[k] = v;
    }
  await setCommissionRates(getRepo(), market, rates);
  revalidatePath('/admin');
  revalidatePath('/app/produits', 'layout');
}

/**
 * Listes de produits : catégories sensibles (badge et rappel de la mention publicité, deux pays) ou promotion interdite
 * en France (badge rouge, exclus des produits gagnants français), selon le champ `liste`.
 */
export async function saveSensitiveRules(formData: FormData) {
  await requireAdmin();
  const prohibited = formData.get('liste') === 'interdits';
  const reset = formData.get('reset') === '1';
  const parsed = parseSensitiveRules(String(formData.get('regles') ?? '').slice(0, 20_000));
  if (prohibited) await setProhibitedRules(getRepo(), reset ? DEFAULT_PROHIBITED_FR_RULES : parsed);
  else await setSensitiveRules(getRepo(), reset ? DEFAULT_SENSITIVE_RULES : parsed);
  clearCatalogCache();
  revalidatePath('/admin');
  revalidatePath('/app', 'layout');
}

/** Chaîne candidate : ajoutée aux chaînes surveillées (elle entre alors dans le relevé quotidien), ou ignorée. */
export async function decideCandidate(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const decision = formData.get('decision') === 'ajouter' ? 'ajoutee' : 'ignoree';
  const repo = getRepo();
  const candidate = (await repo.listCandidates()).find((c) => c.id === id);
  if (!candidate) return;
  const now = new Date().toISOString();
  if (decision === 'ajoutee') {
    const existing = await repo.getChannel(candidate.id);
    if (existing) await repo.updateChannel(candidate.id, { watched: true, source: 'admin', market: candidate.market });
    else {
      await repo.upsertChannels([
        {
          id: candidate.id,
          title: candidate.title,
          url: candidate.url,
          handle: candidate.handle ?? undefined,
          subscribers: candidate.subscribers ?? undefined,
          thumbnail_url: candidate.thumbnail_url ?? undefined,
          country: candidate.country ?? undefined,
          source: 'admin',
          market: candidate.market,
          watched: true,
        },
      ]);
    }
    clearCatalogCache();
  }
  await repo.setCandidateStatus(candidate.id, decision, now);
  revalidatePath('/admin');
}

/** Recherche de chaînes par mots-clés (API YouTube Data, gratuite, dans la part du quota réservée). */
export async function runDiscovery(formData: FormData) {
  await requireAdmin();
  const niche = formData.get('niche');
  await discoverChannels(getRepo(), { niche: isNiche(niche) ? niche : undefined, maxSearches: 5, market: toMarket(formData.get('pays')) });
  revalidatePath('/admin');
}

export async function runEnrichment() {
  await requireAdmin();
  await enrichAllMarkets(getRepo(), { immediate: true });
  clearCatalogCache();
  revalidatePath('/admin');
}
