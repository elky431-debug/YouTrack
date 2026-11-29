import { ArrowRight, ScanSearch, TrendingUp, Wallet } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Pricing } from '@/components/public/pricing';
import { getSessionUser } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import { BRAND, SISTER_BRAND } from '@/lib/brand';

export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: TrendingUp,
    title: 'Produits gagnants',
    text: 'Les produits que les créateurs français taguent le plus, classés par vues cumulées des vidéos qui les taguent. Filtre par marchand, catégorie, prix, Short ou vidéo longue, sur 7 ou 30 jours.',
  },
  {
    icon: ScanSearch,
    title: 'Espion de chaînes',
    text: 'Colle le lien d’une chaîne concurrente : tu vois tous les produits qu’elle tague, avec les vues de chaque vidéo.',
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
            Trouve les produits qui font des vues sur YouTube, <span className="italic text-accent">avant tout le monde.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted sm:text-lg">
            {BRAND} surveille chaque jour les chaînes françaises qui taguent des produits (tests, Shorts, chaînes faceless) et te dit quels produits taguer.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={cta} className="btn-primary px-6">
              Commencer
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="#comment" className="btn-secondary px-6">
              Voir ce que ça fait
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
          <p className="eyebrow text-center">Trois écrans, rien de plus</p>
          <h2 className="mt-2 text-center text-3xl font-bold">Ce que l’extension officielle ne te montre pas</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-muted">
            L’extension YouTube t’affiche les commissions des marchands. {BRAND} te montre ce qui marche chez les autres créateurs.
          </p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="card p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </article>
            ))}
          </div>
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

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-muted sm:flex-row sm:justify-between sm:px-6">
          <p>
            © 2026 {BRAND}. Outil indépendant, non affilié à YouTube ni à Google. Aucune promesse de gains.
          </p>
          <p>Données publiques des vidéos YouTube, sans connexion à ton compte.</p>
        </div>
      </footer>
    </div>
  );
}
