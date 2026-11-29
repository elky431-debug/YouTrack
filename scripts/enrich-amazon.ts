import './load-env';
import { getRepo } from '@/lib/db';
import { enrichAmazonProducts } from '@/lib/jobs/enrich-amazon';

/**
 * Enrichit les produits Amazon par Nexscope (prix, note, avis, catégorie). Sans option : les produits jamais enrichis et
 * ceux enrichis il y a plus de 7 jours. `--tout` : tous les produits Amazon, tout de suite.
 *   npm run enrich:amazon [-- --tout]
 */
enrichAmazonProducts(getRepo(), { force: process.argv.includes('--tout'), limit: 1000 })
  .then((r) => console.log(r.message && !r.checked ? r.message : `${r.checked} produits vérifiés, ${r.enriched} enrichis, ${r.notFound} inconnus de Nexscope${r.message ? ` — ${r.message}` : ''}`))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
