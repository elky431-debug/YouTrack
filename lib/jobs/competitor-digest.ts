import { newRadarCreators, type RadarAlert } from '@/lib/brand-radar';
import { competitorNews } from '@/lib/competitors';
import { addDays, parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { BrandTracker, Catalog, WatchedCompetitor } from '@/lib/db/types';
import { accountTier, limitsOf } from '@/lib/entitlements';
import { toMarket, type Market } from '@/lib/markets';
import { detectTrending, type TrendingProduct } from '@/lib/trending';
import { renderCompetitorDigest } from '@/lib/email/competitor-digest';
import { canSendEmail, sendEmail } from '@/lib/email/send';
import { env, hasFreeAccess, isAdminEmail, isLocalMode } from '@/lib/env';
import { hasAccess } from '@/lib/plans';
import { unsubscribeHeaders, unsubscribeUrls } from '@/lib/unsubscribe';

/**
 * Résumé e-mail du jour : UN e-mail par abonné et par jour au plus, avec les nouvelles vidéos avec produits de ses
 * concurrents surveillés relevées depuis son résumé précédent, et selon son offre les produits qui décollent (Pro) et
 * les nouveaux créateurs sur ses produits suivis (Marque). Rien à dire = pas d'e-mail.
 * Garde-fous : ligne du jour réservée avant l'envoi (table `email_digests`, unique par abonné et par jour), clé
 * d'idempotence Resend, désinscription respectée, abonnement actif exigé.
 */
export const DIGEST_KIND = 'concurrents';
/** Heure d'envoi (Paris) : après le relevé de 5 h. */
export const DIGEST_HOUR_PARIS = 8;
const DONE_KEY = (day: string) => `alertes:concurrents:${day}`;
const TRENDING_KEY = (market: Market, day: string) => `decolle:${market}:${day}`;
/** Un produit n'est signalé qu'une fois par semaine. */
const TRENDING_COOLDOWN_DAYS = 7;
const TRENDING_PER_DAY = 10;

/**
 * Produits qui décollent dans un marché, calculés une fois par jour (gardés dans les réglages), sans ceux déjà signalés
 * les 7 jours d'avant.
 */
export async function dailyTrending(repo: Repo, market: Market, catalog: Catalog, now: Date): Promise<TrendingProduct[]> {
  const day = parisDay(now);
  const stored = (await repo.getSetting(TRENDING_KEY(market, day))) as Array<Omit<TrendingProduct, 'product'> & { productId: string }> | null;
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  if (Array.isArray(stored)) {
    return stored.flatMap((s) => {
      const product = byId.get(s.productId);
      return product ? [{ product, reason: s.reason, channelsBefore: s.channelsBefore, channelsNow: s.channelsNow, viewsBefore: s.viewsBefore, viewsNow: s.viewsNow }] : [];
    });
  }
  const already = new Set<string>();
  for (let i = 1; i < TRENDING_COOLDOWN_DAYS; i++) {
    const prev = (await repo.getSetting(TRENDING_KEY(market, addDays(day, -i)))) as Array<{ productId: string }> | null;
    for (const p of Array.isArray(prev) ? prev : []) already.add(p.productId);
  }
  const views = await repo.listDailyViews({ sinceDay: addDays(day, -4) });
  const found = detectTrending(catalog, views, now)
    .filter((t) => !already.has(t.product.id))
    .slice(0, TRENDING_PER_DAY);
  await repo.setSetting(
    TRENDING_KEY(market, day),
    found.map(({ product, ...rest }) => ({ ...rest, productId: product.id })),
  );
  return found;
}

export interface DigestRunResult {
  users: number;
  sent: number;
  simulated: number;
  skipped: number;
  failed: number;
  message?: string;
}

function parisHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
}

/** Un passage : tous les abonnés qui surveillent au moins un concurrent. `pauseMs` : attente entre deux envois (débit Resend). */
export async function sendCompetitorDigests(repo: Repo, options: { now?: Date; pauseMs?: number } = {}): Promise<DigestRunResult> {
  const now = options.now ?? new Date();
  const day = parisDay(now);
  const result: DigestRunResult = { users: 0, sent: 0, simulated: 0, skipped: 0, failed: 0 };
  if (!canSendEmail() && !isLocalMode()) return { ...result, message: 'RESEND_API_KEY ou EMAIL_FROM absent : alertes e-mail non envoyées.' };

  const [watched, trackers, profiles] = await Promise.all([repo.listAllWatchedCompetitors(), repo.listAllBrandTrackers(), repo.listProfiles()]);
  const byUser = new Map<string, WatchedCompetitor[]>();
  for (const w of watched) byUser.set(w.user_id, [...(byUser.get(w.user_id) ?? []), w]);
  const trackersByUser = new Map<string, BrandTracker[]>();
  for (const t of trackers) trackersByUser.set(t.user_id, [...(trackersByUser.get(t.user_id) ?? []), t]);
  const tierOf = (p: { plan: string; email: string }) =>
    accountTier({ plan: p.plan as never, isAdmin: isAdminEmail(p.email), freeAccess: hasFreeAccess(p.email) });
  // Destinataires : concurrents surveillés, radar marque, ou alertes « produit qui décolle » de leur offre.
  const users = new Set<string>([...byUser.keys(), ...trackersByUser.keys(), ...profiles.filter((p) => limitsOf(tierOf(p)).trendAlerts && tierOf(p)).map((p) => p.id)]);
  if (!users.size) return result;
  // Repère du résumé : tout ce qui est relevé après la lecture du catalogue partira dans le résumé suivant.
  const cutoff = new Date().toISOString();
  const catalog = await repo.loadCatalog({ channelIds: [...new Set(watched.map((w) => w.channel_id))] });
  const marketCatalogs = new Map<Market, Promise<Catalog>>();
  const marketCatalog = (m: Market) => {
    if (!marketCatalogs.has(m)) marketCatalogs.set(m, repo.loadCatalog({ market: m }));
    return marketCatalogs.get(m)!;
  };
  const trendingByMarket = new Map<Market, Promise<TrendingProduct[]>>();
  const trendingFor = (m: Market) => {
    if (!trendingByMarket.has(m)) trendingByMarket.set(m, marketCatalog(m).then((c) => dailyTrending(repo, m, c, now)));
    return trendingByMarket.get(m)!;
  };
  const pause = options.pauseMs ?? (canSendEmail() ? 600 : 0);

  for (const userId of users) {
    result.users += 1;
    const list = byUser.get(userId) ?? [];
    const [profile, prefs] = await Promise.all([repo.getProfile(userId), repo.getEmailPreferences(userId)]);
    const allowed = profile && (hasAccess(profile.plan) || hasFreeAccess(profile.email) || isAdminEmail(profile.email));
    if (!profile || !allowed || prefs?.competitor_alerts === false || prefs?.unsubscribed_at || prefs?.bounced_at) {
      result.skipped += 1;
      continue;
    }
    const limits = limitsOf(tierOf(profile));
    const market = toMarket(profile.market);
    const since = await repo.lastDigestAt(userId, DIGEST_KIND);
    const news = list.length ? competitorNews(catalog, list, 200).filter((n) => !since || n.foundAt > since) : [];
    const trending = limits.trendAlerts ? await trendingFor(market) : [];
    const userTrackers = limits.brandRadar ? (trackersByUser.get(userId) ?? []).filter((t) => t.market === market) : [];
    // Premier résumé : seulement les nouveaux créateurs des dernières 24 heures (pas tout l'historique).
    const radar: RadarAlert[] = userTrackers.length ? newRadarCreators(await marketCatalog(market), userTrackers, since ?? new Date(now.getTime() - 86_400_000).toISOString()) : [];
    if (!news.length && !trending.length && !radar.length) {
      result.skipped += 1;
      continue;
    }
    // Réservation de la ligne du jour : si elle existe déjà (autre passage), on n'envoie rien.
    if (!(await repo.claimDigest(userId, DIGEST_KIND, day))) {
      result.skipped += 1;
      continue;
    }
    const sentAt = cutoff;
    const videoIds = [...news.map((n) => n.video.id), ...radar.map((r) => r.video.id)];
    try {
      const locale = profile.locale === 'en' ? 'en' : 'fr';
      const mail = renderCompetitorDigest(news, { siteUrl: env.siteUrl, unsubscribe: unsubscribeUrls(userId, DIGEST_KIND).page }, locale, { trending, radar });
      const r = await sendEmail({
        to: profile.email,
        ...mail,
        headers: unsubscribeHeaders(userId, DIGEST_KIND),
        idempotencyKey: `${DIGEST_KIND}-${userId}-${day}`,
        tags: [{ name: 'type', value: 'alertes_concurrents' }],
      });
      await repo.finishDigest(userId, DIGEST_KIND, day, { status: r.mode === 'resend' ? 'envoye' : 'simule', provider_id: r.id, video_ids: videoIds, sent_at: sentAt });
      if (r.mode === 'resend') result.sent += 1;
      else result.simulated += 1;
    } catch (error) {
      // Échec : la ligne du jour reste (pas de second essai aujourd'hui) ; ces vidéos partiront dans le résumé suivant.
      await repo.finishDigest(userId, DIGEST_KIND, day, { status: 'echec', video_ids: videoIds, message: error instanceof Error ? error.message.slice(0, 300) : String(error) });
      result.failed += 1;
    }
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  return result;
}

/** Passage quotidien (tâche planifiée) : à partir de 8 h (Paris), une fois par jour. */
export async function dailyCompetitorDigests(repo: Repo, now = new Date()): Promise<DigestRunResult | null> {
  const day = parisDay(now);
  if (parisHour(now) < DIGEST_HOUR_PARIS || (await repo.getSetting(DONE_KEY(day)))) return null;
  const result = await sendCompetitorDigests(repo, { now });
  await repo.setSetting(DONE_KEY(day), { at: now.toISOString(), ...result });
  return result;
}
