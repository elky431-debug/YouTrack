import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatPlanPrice, PLANS } from '@/lib/plans';

const FEATURES = [
  'Mes concurrents : les chaînes de ta niche, leurs produits tagués, leurs vues, et ce que tu ne tagues pas encore',
  'Alerte quand un concurrent surveillé publie une vidéo avec des produits',
  'Les produits les plus tagués par les créateurs français, classés par vues',
  'Filtres : marchand, catégorie, prix, Short ou vidéo, 7 ou 30 jours',
  'Fiche produit : vidéos, vues, courbe d’apparition',
  'Espion de chaînes : tous les produits tagués par une chaîne',
  'Suivi de tes commissions par produit et par vidéo (saisie ou CSV)',
];

/** Les deux offres. `action` : bouton de chaque offre (formulaire de paiement dans l'appli, lien sur l'accueil). */
export function Pricing({ foundersLeft, action }: { foundersLeft: number | null; action: (plan: 'tagtout' | 'fondateur', disabled: boolean) => ReactNode }) {
  const foundersOpen = foundersLeft === null || foundersLeft > 0;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <article className={`card relative flex flex-col p-6 ${foundersOpen ? 'border-accent ring-1 ring-accent' : 'opacity-75'}`}>
        <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">
          {foundersOpen ? (foundersLeft === null ? 'Offre de lancement' : `Plus que ${foundersLeft} place${foundersLeft > 1 ? 's' : ''}`) : 'Complet'}
        </span>
        <h2 className="text-lg font-bold">{PLANS.fondateur.name}</h2>
        <p className="mt-1 text-sm text-muted">{PLANS.fondateur.description}</p>
        <p className="mt-4">
          <span className="text-4xl font-bold tracking-tight">{formatPlanPrice('fondateur')}</span>
          <span className="text-sm text-muted"> / mois, à vie</span>
        </p>
        <Features />
        <div className="mt-6">{action('fondateur', !foundersOpen)}</div>
      </article>
      <article className="card flex flex-col p-6">
        <h2 className="text-lg font-bold">{PLANS.tagtout.name}</h2>
        <p className="mt-1 text-sm text-muted">{PLANS.tagtout.description}</p>
        <p className="mt-4">
          <span className="text-4xl font-bold tracking-tight">{formatPlanPrice('tagtout')}</span>
          <span className="text-sm text-muted"> / mois</span>
        </p>
        <Features />
        <div className="mt-6">{action('tagtout', false)}</div>
      </article>
    </div>
  );
}

function Features() {
  return (
    <ul className="mt-5 space-y-2.5 text-sm">
      {FEATURES.map((f) => (
        <li key={f} className="flex gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
          <span>{f}</span>
        </li>
      ))}
    </ul>
  );
}
