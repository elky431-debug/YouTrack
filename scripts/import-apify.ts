import './load-env';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { getRepo } from '@/lib/db';
import { isSupabaseConfigured } from '@/lib/env';
import { importApifyItems, readExport } from '@/lib/jobs/import';
import { toMarket } from '@/lib/markets';

/**
 * Importe un export Apify (actor YouTube Shopping) dans la base : chaînes, vidéos, produits, tags et vues, et ajoute
 * les chaînes du fichier à la liste surveillée.
 *
 *   npm run import:apify -- export.json [autre-export.json …] [--pays=US] [--ne-pas-surveiller] [--garder-exemple]
 *
 * --pays : marché de l'export (geo de l'actor), FR par défaut.
 *
 * Base : Supabase si ses clés sont dans .env.local, sinon la base locale (.data/local-db.json).
 */
async function main() {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  if (!files.length) throw new Error('Donne le fichier exporté d’Apify : npm run import:apify -- export.json');
  const repo = getRepo();
  console.log(`Base : ${isSupabaseConfigured() ? 'Supabase' : 'locale (.data/local-db.json)'}`);
  for (const file of files) {
    const items = readExport(readFileSync(file, 'utf8'));
    const market = toMarket(args.find((a) => a.startsWith('--pays='))?.slice(7));
    const r = await importApifyItems(repo, items, { watch: !args.includes('--ne-pas-surveiller'), keepSample: args.includes('--garder-exemple'), source: basename(file), market });
    console.log(`\n${basename(file)} : ${r.items} lignes lues${r.skipped ? `, ${r.skipped} ignorées` : ''} (relevé du ${r.days.join(', ')})`);
    if (r.purged && (r.purged.products || r.purged.channels)) {
      console.log(`  Données d’exemple retirées : ${r.purged.products} produits, ${r.purged.videos} vidéos, ${r.purged.channels} chaînes.`);
    }
    console.log(`  ${r.products} produits, ${r.videos} vidéos, ${r.tags} tags`);
    console.log(`  ${r.channels.total} chaînes (${r.channels.added} nouvelles), ${r.channels.watched} ajoutées à la liste surveillée`);
    if (r.enrich) console.log(r.enrich.message && !r.enrich.checked ? `  ${r.enrich.message}` : `  Amazon (Nexscope) : ${r.enrich.enriched} produits enrichis, ${r.enrich.notFound} inconnus${r.enrich.message ? ` — ${r.enrich.message}` : ''}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
