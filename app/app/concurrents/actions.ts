'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSubscriber } from '@/lib/auth/session';
import { isNiche } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import { CompetitorError, nicheFromChannel } from '@/lib/jobs/competitor-profile';
import { messages } from '@/lib/i18n';

export interface ChannelFormState {
  error?: string;
  url?: string;
}

/** « Ma chaîne » : niche déduite de ses produits tagués et des titres de ses vidéos (gratuit). */
export async function saveMyChannel(_prev: ChannelFormState, formData: FormData): Promise<ChannelFormState> {
  const viewer = await requireSubscriber('/app/concurrents');
  const url = String(formData.get('url') ?? '').trim();
  const t = messages(viewer.locale).competitors.errors;
  if (!url) return { error: t.url, url };
  const repo = getRepo();
  let found;
  try {
    found = await nicheFromChannel(repo, url);
  } catch (error) {
    if (error instanceof CompetitorError) return { error: t[error.code], url };
    console.error('[concurrents]', error instanceof Error ? error.message : error);
    return { error: t.failed, url };
  }
  const previous = await repo.getCompetitorProfile(viewer.user.id);
  await repo.saveCompetitorProfile({
    user_id: viewer.user.id,
    channel_url: found.url,
    channel_id: found.channelId,
    channel_title: found.title,
    // Sans signal (aucun produit ni titre reconnu) : on garde la niche choisie avant, s'il y en a une.
    niche: found.guess.niche ?? previous?.niche ?? null,
    niche_source: found.guess.niche ? 'chaine' : (previous?.niche_source ?? 'choix'),
    niche_scores: { ...found.guess.scores, _produits: found.guess.products, _titres: found.guess.titles },
  });
  revalidatePath('/app/concurrents');
  redirect(found.guess.niche ? '/app/concurrents' : '/app/concurrents?modifier=1&niche=inconnue');
}

/** « Ma niche » choisie dans la liste (la chaîne renseignée, s'il y en a une, est gardée pour la comparaison). */
export async function saveMyNiche(formData: FormData) {
  const viewer = await requireSubscriber('/app/concurrents');
  const niche = formData.get('niche');
  if (!isNiche(niche)) redirect('/app/concurrents?modifier=1');
  const repo = getRepo();
  const previous = await repo.getCompetitorProfile(viewer.user.id);
  await repo.saveCompetitorProfile({
    user_id: viewer.user.id,
    channel_url: previous?.channel_url ?? null,
    channel_id: previous?.channel_id ?? null,
    channel_title: previous?.channel_title ?? null,
    niche,
    niche_source: 'choix',
    niche_scores: previous?.niche_scores ?? {},
  });
  revalidatePath('/app/concurrents');
  redirect('/app/concurrents');
}

/** Oublie la chaîne de l'abonné (la niche reste). */
export async function forgetMyChannel() {
  const viewer = await requireSubscriber('/app/concurrents');
  const repo = getRepo();
  const previous = await repo.getCompetitorProfile(viewer.user.id);
  if (previous) await repo.saveCompetitorProfile({ ...previous, channel_url: null, channel_id: null, channel_title: null, niche_source: 'choix' });
  revalidatePath('/app/concurrents');
  redirect('/app/concurrents');
}

/**
 * « Surveiller ce concurrent ». Une chaîne que Tagtout ne relève pas chaque jour est proposée à l'admin (liste des
 * candidates) : aucun scan payant n'est lancé pour elle.
 */
export async function toggleCompetitor(formData: FormData) {
  const viewer = await requireSubscriber('/app/concurrents');
  const channelId = String(formData.get('channelId') ?? '');
  const watch = formData.get('watch') === '1';
  const repo = getRepo();
  const channel = channelId ? await repo.getChannel(channelId) : null;
  if (!channel) return;
  await repo.setWatchedCompetitor(viewer.user.id, channel.id, watch);
  if (watch && !channel.watched && channel.id.startsWith('UC')) {
    await repo.addCandidates(
      [
        {
          id: channel.id,
          title: channel.title,
          handle: channel.handle,
          url: channel.url,
          subscribers: channel.subscribers,
          thumbnail_url: channel.thumbnail_url,
          country: channel.country,
          niche: (await repo.getCompetitorProfile(viewer.user.id))?.niche ?? null,
          keyword: null,
          origin: 'abonne',
          market: channel.market,
        },
      ],
      new Date().toISOString(),
    );
  }
  revalidatePath('/app', 'layout');
}

/** Nouveautés des concurrents surveillés : tout marquer comme vu. */
export async function markNewsSeen() {
  const viewer = await requireSubscriber('/app/concurrents');
  await getRepo().markCompetitorsSeen(viewer.user.id, new Date().toISOString());
  revalidatePath('/app', 'layout');
}
