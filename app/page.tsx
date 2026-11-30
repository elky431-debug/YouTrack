import { ArrowRight, Check, Eye, ScanSearch, Swords, TrendingUp, Wallet } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Pricing } from '@/components/public/pricing';
import { SiteFooter } from '@/components/public/site-chrome';
import { getSessionUser } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import { BRAND, SISTER_BRAND } from '@/lib/brand';

export const dynamic = 'force-dynamic';

/** Les deux outils mis en avant : ce que font les concurrents (jamais leurs ventes, qui ne sont pas publiques). */
const HIGHLIGHTS = [
  {
    icon: Swords,
    title: 'Mes concurrents',
    text: 'Donne le lien de ta chaîne : Tagtout devine ta niche et te montre les chaînes françaises qui taguent des produits dans la même niche.',
    points: [
      'Classées par vues de leurs vidéos avec produits sur 30 jours, ou par progression',
      'Leurs produits tagués et leurs meilleures vidéos',
      'Les produits qu’ils taguent et que tu ne tagues pas encore',
      'Alerte quand un concurrent surveillé publie une vidéo avec des produits',
    ],
  },
  {
    icon: ScanSearch,
    title: 'Espion de chaînes',
    text: 'Colle le lien de n’importe quelle chaîne : tu vois les produits tagués sur ses dernières vidéos, avec les vues de chaque vidéo.',
    points: ['Produits tagués vidéo par vidéo', 'Vues, date et format (Short ou vidéo longue)', 'Prix, note et avis des produits Amazon'],
  },
];

const MORE = [
  {
    icon: TrendingUp,
    title: 'Produits gagnants',
    text: 'Les produits les plus tagués par les créateurs français, classés par les vues des vidéos qui les taguent. Filtres par marchand, catégorie, prix, format, 7 ou 30 jours.',
  },
  {
    icon: Wallet,
    title: 'Suivi des gains',
    text: 'Saisis ou importe tes commissions (CSV) et vois ce que rapporte chaque produit et chaque vidéo, avec ton taux de commission réel.',
  },
];

const FACTS = [
  { value: '13 oct. 2026', label: 'ouverture de YouTube Shopping aux créateurs en France' },
  { value: '500', label: 'abonnés suffisent pour rejoindre le programme (Programme Partenaire YouTube)' },
  { value: '4', label: 'marchands au lancement : Amazon, Cdiscount, Leroy Merlin, SharkNinja' },
];

export default async function Home() {
  const [user, foundersLeft] = await Promise.all([getSessionUser(), remainingSeats('fondateur').catch(() => null)]);
  const cta = user ? '/app' : '/connexion?suite=/abonnement';
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2">
            <Link href="#offres" className="btn-ghost btn-sm hidden sm:inline-flex">
              Offres
            </Link>
            <Link href={user ? '/app' : '/connexion'} className="btn-secondary btn-sm">
              {user ? 'Ouvrir l’appli' : 'Connexion'}
            </Link>
          </nav>
        </div>
      </header>

      <main id="contenu">
        <section className="mx-auto max-w-4xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pt-24">
          <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs font-medium text-muted">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            Le premier outil français pour les affiliés YouTube Shopping
          </p>
          <h1 className="text-4xl font-bold leading-[1.1] sm:text-6xl">
            Vois ce que tes concurrents taguent sur YouTube <span className="italic text-accent">et ce qui leur rapporte des vues.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted sm:text-lg">
            {BRAND} relève chaque jour les vidéos des créateurs français qui taguent des produits. Donne ta chaîne : tu vois tes concurrents, leurs
            produits tagués, les vues de leurs vidéos, et les produits que tu ne tagues pas encore.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={user ? '/app/concurrents' : cta} className="btn-primary px-6">
              Voir mes concurrents
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="#comment" className="btn-secondary px-6">
              Comment ça marche
            </Link>
          </div>
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-3 sm:px-6">
            {FACTS.map((f) => (
              <div key={f.label}>
                <p className="text-3xl font-bold tracking-tight text-accent">{f.value}</p>
                <p className="mt-1 text-sm text-muted">{f.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="comment" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="eyebrow text-center">Ta concurrence, vidéo par vidéo</p>
          <h2 className="mt-2 text-center text-3xl font-bold">Ce que l’extension officielle ne te montre pas</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-muted">
            L’extension YouTube t’affiche les commissions des marchands. {BRAND} te montre ce que taguent les autres créateurs de ta niche, et les vues
            que ça leur rapporte.
          </p>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            {HIGHLIGHTS.map(({ icon: Icon, title, text, points }, i) => (
              <article key={title} className={`card p-6 sm:p-8 ${i === 0 ? 'border-accent ring-1 ring-accent' : ''}`}>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-xl font-semibold">{title}</h3>
                  {i === 0 && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-on-accent">Nouveau</span>}
                </div>
                <p className="mt-4 text-sm text-muted">{text}</p>
                <ul className="mt-4 space-y-2 text-sm">
                  {points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {MORE.map(({ icon: Icon, title, text }) => (
              <article key={title} className="card flex gap-4 p-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-muted">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{text}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="mx-auto mt-8 flex max-w-2xl items-start justify-center gap-2 text-center text-xs text-muted">
            <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {BRAND} mesure ce qui est public : les produits tagués et les vues des vidéos. Les ventes des autres créateurs ne sont pas publiques : on ne
              les invente pas.
            </span>
          </p>
        </section>

        <section id="offres" className="bg-surface py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <p className="eyebrow text-center">Offres</p>
            <h2 className="mt-2 text-center text-3xl font-bold">Un abonnement, tout compris</h2>
            <p className="mb-10 mt-3 text-center text-muted">Sans engagement. Tu fais aussi TikTok Shop ? Demande le pack {SISTER_BRAND} + {BRAND}.</p>
            <Pricing
              foundersLeft={foundersLeft}
              action={(plan, disabled) =>
                disabled ? (
                  <span className="btn-secondary w-full opacity-60">Complet</span>
                ) : (
                  <Link href={cta} className={plan === 'fondateur' ? 'btn-primary w-full' : 'btn-secondary w-full'}>
                    {plan === 'fondateur' ? 'Prendre l’offre fondateur' : 'Prendre Tagtout'}
                  </Link>
                )
              }
            />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
