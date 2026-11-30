import './load-env';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { APIFY_MAX_PRODUCTS_PER_INPUT, APIFY_PRICE_PER_PRODUCT_USD, ApifyProvider, buildActorInput } from '@/lib/data/apify';
import { monthlyBudgetLeft, recordApifyCost } from '@/lib/costs';
import { getRepo } from '@/lib/db';
import { env, isApifyConfigured, isSupabaseConfigured } from '@/lib/env';
import { importApifyItems } from '@/lib/jobs/import';
import { MARKET_INFO, toMarket } from '@/lib/markets';

/**
 * Relevé « découverte » par recherches YouTube : lance l'actor Apify sur les recherches de data/recherches-fr.txt
 * (pays FR), attend la fin, garde l'export brut dans data/apify/, puis l'importe comme `npm run import:apify` :
 * produits, vidéos, chaînes, et chaque chaîne qui tague au moins un produit rejoint la liste surveillée. Les produits
 * Amazon sont ensuite enrichis par Nexscope si NEXSCOPE_API_KEY est là.
 *
 *   npm run releve:recherches [-- --plafond=5] [--pays=US] [--fichier=data/recherches-fr.txt] [--sans-import]
 *
 * --pays=US : recherches en anglais de data/recherches-us.txt, geo US, chaînes et produits rangés dans le marché US.
 *
 * Le plafond (dollars, 5 par défaut, jamais plus que ce qui reste du plafond mensuel) est passé à Apify
 * (`maxTotalChargeUsd`). 20 produits au plus par recherche : 12 recherches = 240 produits = 0,96 $ au maximum.
 */
function arg(name: string): string | null {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : null;
}

async function main() {
  if (!isApifyConfigured()) throw new Error('APIFY_TOKEN manquant : ajoute-le dans .env.local (console Apify › Settings › API & Integrations).');
  const market = toMarket(arg('pays'));
  const file = arg('fichier') ?? (market === 'US' ? 'data/recherches-us.txt' : 'data/recherches-fr.txt');
  const queries = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (!queries.length) throw new Error(`Aucune recherche dans ${file}.`);
  const asked = Number(arg('plafond') ?? 5);
  if (!Number.isFinite(asked) || asked <= 0) throw new Error('--plafond doit être un montant en dollars, par exemple --plafond=5');
  // Jamais au-delà de ce qui reste du plafond mensuel de tous les services payants (COST_MONTHLY_LIMIT_USD).
  const left = await monthlyBudgetLeft(getRepo());
  const cap = Math.min(asked, left);
  if (cap < 0.05) throw new Error(`Plafond mensuel des coûts presque atteint (reste ${left.toFixed(2)} $) : relevé annulé.`);
  // 20 produits au plus par recherche (règle des coûts), moins si le plafond l'exige.
  const perQuery = Math.max(1, Math.min(APIFY_MAX_PRODUCTS_PER_INPUT, Math.floor((cap - 0.01) / APIFY_PRICE_PER_PRODUCT_USD / queries.length)));
  const input = buildActorInput(queries, env.apifyMaxVideosPerChannel, '', MARKET_INFO[market].geo, { maxProductsPerInput: perQuery });

  console.log(`Actor ${env.apifyActorId} · pays ${MARKET_INFO[market].geo} · ${queries.length} recherches · ${perQuery} produits max par recherche · plafond ${cap} $`);
  const provider = new ApifyProvider();
  const runId = await provider.startRun(input, { maxChargeUsd: cap, timeoutSecs: 3600 });
  console.log(`Passage lancé : ${runId} (suivi aussi sur console.apify.com).`);

  let info = await provider.runInfo(runId);
  const started = Date.now();
  while (info.status === 'READY' || info.status === 'RUNNING') {
    await sleep(15_000);
    info = await provider.runInfo(runId);
    const min = Math.round((Date.now() - started) / 60_000);
    process.stdout.write(`\r  ${info.status.toLowerCase()} · ${min} min · ${info.costUsd !== null ? `${info.costUsd.toFixed(2)} $` : 'coût en cours'}   `);
  }
  console.log('');
  if (info.status !== 'SUCCEEDED') {
    await recordApifyCost(getRepo(), info.costUsd ?? 0, new Date(), market);
    throw new Error(`Passage ${info.status.toLowerCase()}${info.message ? ` : ${info.message}` : ''}`);
  }

  await recordApifyCost(getRepo(), info.costUsd ?? 0, new Date(), market);
  const items = await provider.allItems(runId);
  mkdirSync('data/apify', { recursive: true });
  const out = `data/apify/${new Date().toISOString().slice(0, 10)}-recherches-${runId}.json`;
  writeFileSync(out, JSON.stringify(items, null, 1));
  console.log(`${items.length} lignes, coût ${info.costUsd !== null ? `${info.costUsd.toFixed(2)} $` : 'inconnu'} · export gardé dans ${out}`);

  if (process.argv.includes('--sans-import')) return;
  console.log(`Import dans la base ${isSupabaseConfigured() ? 'Supabase' : 'locale'}…`);
  const r = await importApifyItems(getRepo(), items, { source: out, market });
  console.log(`  ${r.products} produits, ${r.videos} vidéos, ${r.tags} tags, ${r.skipped} lignes sans vidéo ignorées`);
  console.log(`  ${r.channels.total} chaînes (${r.channels.added} nouvelles), ${r.channels.watched} ajoutées à la liste surveillée`);
  if (r.enrich) console.log(r.enrich.message && !r.enrich.checked ? `  ${r.enrich.message}` : `  Amazon (Nexscope) : ${r.enrich.enriched} enrichis, ${r.enrich.notFound} inconnus${r.enrich.message ? ` — ${r.enrich.message}` : ''}`);
}

main().catch((error) => {
  console.error(`\n${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
