import './load-env';
import { getRepo } from '@/lib/db';
import { enrichAmazonProducts } from '@/lib/jobs/enrich-amazon';

/**
 * Enrichit tout de suite les produits Amazon qui y ont droit (demandés par un abonné, top 50 jamais enrichis, top 30
 * à mettre à jour), dans la limite du plafond de crédits du jour.
 *   npm run enrich:amazon
 */
enrichAmazonProducts(getRepo(), { immediate: true })
  .then((r) =>
    console.log(
      r.message && !r.checked
        ? r.message
        : `${r.checked} produits vérifiés en ${r.calls ?? 0} appel(s), ${r.enriched} enrichis, ${r.notFound} inconnus · ${r.credits ?? 0} crédits${r.message ? ` — ${r.message}` : ''}`,
    ),
  )
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
