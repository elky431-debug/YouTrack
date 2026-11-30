import { Bell, ChevronRight, Swords, Target } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MyChannelForm } from '@/components/competitors/channel-form';
import { Progression } from '@/components/competitors/progression';
import { WatchButton } from '@/components/competitors/watch-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { SubmitButton } from '@/components/ui/submit-button';
import { ChannelAvatar, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { competitorNews, isNiche, NICHES, rankCompetitors, type CompetitorSort, type Niche } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import type { CompetitorProfile } from '@/lib/db/types';
import { formatAgo, formatCompact, formatNumber } from '@/lib/format';
import { forgetMyChannel, markNewsSeen, saveMyNiche } from './actions';

export const metadata: Metadata = { title: 'Mes concurrents' };

const SORTS: Array<{ id: CompetitorSort; label: string }> = [
  { id: 'vues', label: 'Vues sur 30 jours' },
  { id: 'progression', label: 'Progression' },
];

function NicheForm({ current }: { current: string | null }) {
  return (
    <form action={saveMyNiche} className="space-y-3">
      <label htmlFor="niche" className="label">
        Ta niche
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select id="niche" name="niche" defaultValue={current ?? ''} className="field flex-1" required>
          <option value="" disabled>
            Choisis ta niche
          </option>
          {NICHES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <SubmitButton pendingLabel="Enregistrement…" className="btn-secondary">
          Voir mes concurrents
        </SubmitButton>
      </div>
    </form>
  );
}

function Setup({ profile, unknownNiche }: { profile: CompetitorProfile | null; unknownNiche: boolean }) {
  return (
    <>
      {unknownNiche && (
        <div className="mb-4">
          <Notice tone="warn">
            Ta chaîne ne donne pas encore assez d’indices (produits tagués, titres de vidéos) pour deviner ta niche : choisis-la dans la liste.
          </Notice>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-base font-semibold">Ta chaîne</h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            Tagtout devine ta niche d’après les produits que tu tagues et les titres de tes vidéos, puis te montre ce que tes concurrents taguent et que
            tu ne tagues pas encore.
          </p>
          <MyChannelForm defaultUrl={profile?.channel_url ?? ''} />
        </section>
        <section className="card p-5">
          <h2 className="text-base font-semibold">Ou choisis ta niche</h2>
          <p className="mb-4 mt-1 text-sm text-muted">Pas encore de chaîne, ou tu veux regarder une autre niche ? Choisis-la directement.</p>
          <NicheForm current={profile?.niche ?? null} />
        </section>
      </div>
    </>
  );
}

export default async function CompetitorsPage({ searchParams }: { searchParams: { tri?: string; modifier?: string; niche?: string } }) {
  const viewer = await requireSubscriber('/app/concurrents');
  const repo = getRepo();
  const [profile, watched, catalog] = await Promise.all([repo.getCompetitorProfile(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id), getCatalog()]);
  const niche: Niche | null = isNiche(profile?.niche) ? profile.niche : null;
  const editing = searchParams.modifier === '1' || !niche;

  const header = (
    <PageHeader
      eyebrow="Mes concurrents"
      title="Ce que taguent les chaînes de ta niche"
      description="Les chaînes qui taguent des produits dans ta niche, classées par les vues de leurs vidéos avec produits. Repère leurs produits que tu ne tagues pas encore."
    />
  );

  if (editing) {
    return (
      <>
        {header}
        <Setup profile={profile} unknownNiche={searchParams.niche === 'inconnue'} />
        {niche && (
          <p className="mt-4 text-sm">
            <Link href="/app/concurrents" className="text-muted underline hover:text-fg">
              Revenir à mes concurrents ({niche})
            </Link>
          </p>
        )}
      </>
    );
  }

  const sort: CompetitorSort = searchParams.tri === 'progression' ? 'progression' : 'vues';
  const rows = rankCompetitors(catalog, niche, { exclude: profile?.channel_id, sort });
  const watchedIds = new Set(watched.map((w) => w.channel_id));
  const news = competitorNews(catalog, watched, 8);
  const unseen = news.filter((n) => n.unseen).length;
  const scores = profile?.niche_scores ?? {};

  return (
    <>
      {header}

      <section className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
          <Target className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            Ta niche : <strong>{niche}</strong>
          </p>
          <p className="text-xs text-muted">
            {profile?.niche_source === 'chaine' && profile.channel_title
              ? `Déduite de ta chaîne ${profile.channel_title} (${[
                  scores._produits ? `${scores._produits} produit${scores._produits > 1 ? 's' : ''} tagué${scores._produits > 1 ? 's' : ''}` : null,
                  scores._titres ? `${scores._titres} titre${scores._titres > 1 ? 's' : ''} de vidéo` : null,
                ]
                  .filter(Boolean)
                  .join(', ')})`
              : profile?.channel_title
                ? `Choisie dans la liste · ta chaîne : ${profile.channel_title}`
                : 'Choisie dans la liste · renseigne ta chaîne pour voir les produits que tu ne tagues pas encore'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/concurrents?modifier=1" className="btn-secondary btn-sm">
            Changer
          </Link>
          {profile?.channel_id && (
            <form action={forgetMyChannel}>
              <button type="submit" className="btn-ghost btn-sm text-muted">
                Oublier ma chaîne
              </button>
            </form>
          )}
        </div>
      </section>

      {watched.length > 0 && (
        <section className="card mb-5 overflow-hidden" aria-labelledby="nouveautes">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id="nouveautes" className="flex items-center gap-2 text-base font-semibold">
              <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
              Nouveautés de tes concurrents surveillés
              {unseen > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">{unseen}</span>}
            </h2>
            {unseen > 0 && (
              <form action={markNewsSeen}>
                <button type="submit" className="btn-ghost btn-sm text-muted">
                  Tout marquer comme vu
                </button>
              </form>
            )}
          </div>
          {news.length ? (
            <ul className="divide-y divide-line">
              {news.map((n) => (
                <li key={`${n.channel.id}-${n.video.id}`} className="flex items-start gap-3 px-5 py-3">
                  <VideoThumb videoId={n.video.id} isShort={n.video.is_short} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      {n.unseen && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" aria-label="Nouveau" />}
                      <Link href={`/app/concurrents/${encodeURIComponent(n.channel.id)}`} className="font-medium text-fg hover:underline">
                        {n.channel.title}
                      </Link>{' '}
                      · {formatAgo(n.video.published_at ?? n.foundAt)}
                    </p>
                    <a href={n.video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-1 text-sm font-medium hover:underline">
                      {n.video.title}
                    </a>
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      {n.products.slice(0, 4).map((p) => (
                        <Link key={p.id} href={`/app/produits/${p.id}`} className="chip max-w-full truncate hover:text-fg">
                          {p.title}
                        </Link>
                      ))}
                      {n.products.length > 4 && <span className="chip">+{n.products.length - 4}</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-sm text-muted">
              Rien de nouveau pour l’instant. Dès qu’un concurrent surveillé publie une vidéo avec des produits tagués, elle apparaît ici.
            </p>
          )}
          <p className="border-t border-line px-5 py-2.5 text-xs text-muted">
            Tu reçois aussi ces nouveautés par e-mail, une fois par jour au plus.{' '}
            <Link href="/app/compte" className="underline">
              Régler les alertes e-mail
            </Link>
          </p>
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">
          {rows.length ? `${formatNumber(rows.length)} chaîne${rows.length > 1 ? 's' : ''} dans ta niche` : 'Chaînes de ta niche'}
        </h2>
        <nav aria-label="Trier les concurrents" className="flex gap-1 rounded-xl border border-line p-1">
          {SORTS.map((s) => (
            <Link
              key={s.id}
              href={s.id === 'vues' ? '/app/concurrents' : `/app/concurrents?tri=${s.id}`}
              aria-current={sort === s.id ? 'page' : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${sort === s.id ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:text-fg'}`}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Swords} title={`Pas encore de chaîne qui tague des produits ${niche}`}>
          Tagtout cherche chaque jour de nouvelles chaînes françaises par mots-clés de niche. Elles apparaîtront ici dès qu’elles seront relevées. En attendant,
          tu peux analyser une chaîne que tu connais avec l’<Link href="/app/espion" className="underline">espion de chaînes</Link>.
        </EmptyState>
      ) : (
        <section className="card overflow-hidden">
          <ol className="divide-y divide-line">
            {rows.map((r, i) => (
              <li key={r.channel.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                <Link href={`/app/concurrents/${encodeURIComponent(r.channel.id)}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-muted">{i + 1}</span>
                  <ChannelAvatar src={r.channel.thumbnail_url} title={r.channel.title} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{r.channel.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[
                        r.channel.subscribers !== null ? `${formatCompact(r.channel.subscribers)} abonnés` : r.channel.handle,
                        `${r.nicheProducts} produit${r.nicheProducts > 1 ? 's' : ''} ${niche}`,
                        `${r.videos} vidéo${r.videos > 1 ? 's' : ''} avec produits`,
                        r.lastTaggedAt ? `dernière ${formatAgo(r.lastTaggedAt)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </Link>
                <div className="flex items-center justify-between gap-4 pl-9 sm:justify-end sm:pl-0">
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatCompact(r.views30)}</p>
                    <p className="text-xs text-muted">vues 30 j</p>
                  </div>
                  <div className="w-20 text-right">
                    <Progression value={r.progression} />
                  </div>
                  <WatchButton channelId={r.channel.id} watched={watchedIds.has(r.channel.id)} compact />
                  <Link href={`/app/concurrents/${encodeURIComponent(r.channel.id)}`} className="hidden text-muted hover:text-fg sm:block" aria-label={`Voir ${r.channel.title}`}>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-3 text-xs text-muted">
        Vues 30 j : vues gagnées en 30 jours par les vidéos avec produits de la chaîne. Progression : vues par jour des 7 derniers jours comparées aux 23
        jours d’avant.
      </p>
    </>
  );
}
