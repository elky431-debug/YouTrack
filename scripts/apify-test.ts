import './load-env';
import { setTimeout as sleep } from 'node:timers/promises';
import { ApifyProvider, buildActorInput } from '@/lib/data/apify';
import { normalizeItems } from '@/lib/data/normalize';
import { env, isApifyConfigured } from '@/lib/env';

/**
 * Test du cahier des charges : lancer l'actor sur ~10 chaînes françaises qui taguent déjà des produits (pays FR) et
 * vérifier qu'il en sort assez de produits. Usage :
 *   npm run apify:test -- https://www.youtube.com/@chaine1 https://www.youtube.com/@chaine2 …
 * Affiche l'entrée envoyée, les champs reçus, ce que Tagtout en comprend, et le coût.
 */
async function main() {
  if (!isApifyConfigured()) throw new Error('APIFY_TOKEN manquant (.env.local).');
  const urls = process.argv.slice(2).filter((a) => a.startsWith('http') || a.startsWith('@'));
  if (!urls.length) throw new Error('Donne les adresses des chaînes à tester en arguments.');
  const provider = new ApifyProvider();
  console.log(`Actor : ${env.apifyActorId}`);
  console.log('Entrée envoyée :', JSON.stringify(buildActorInput(urls, env.apifyMaxVideosPerChannel), null, 2));
  const runId = await provider.startScan(urls);
  console.log(`Passage lancé : ${runId}. Attente de la fin…`);
  for (;;) {
    const state = await provider.getScan(runId);
    if (state.status === 'en_cours') {
      process.stdout.write('.');
      await sleep(10_000);
      continue;
    }
    console.log('');
    if (state.status === 'echec') throw new Error(state.message ?? 'Échec du passage.');
    const raw = await provider.rawItems(runId, 3);
    console.log('Champs de la première ligne :', raw[0] ? Object.keys(raw[0] as object).join(', ') : '(aucune ligne)');
    console.log('Exemple de ligne brute :', JSON.stringify(raw[0] ?? null, null, 2).slice(0, 3000));
    const { tags, skipped } = normalizeItems(raw);
    console.log(`Lecture d'essai sur 3 lignes : ${tags.length} couples vidéo-produit, ${skipped} lignes illisibles.`);
    const videos = new Set(state.tags.map((t) => t.video.id));
    const products = new Set(state.tags.map((t) => `${t.product.merchant}|${t.product.url ?? t.product.title}`));
    const channels = new Set(state.tags.map((t) => t.video.channel.id ?? t.video.channel.handle ?? '?'));
    console.log(`Résultat : ${state.tags.length} tags, ${videos.size} vidéos, ${products.size} produits, ${channels.size} chaînes, ${state.skipped} lignes illisibles.`);
    console.log(`Coût annoncé : ${state.costUsd ?? 'inconnu'} $`);
    console.log('Exemples :', state.tags.slice(0, 5).map((t) => `${t.product.title} · ${t.product.merchant ?? '?'} · ${t.product.price ?? '?'} ${t.product.currency ?? ''} · vidéo ${t.video.id} (${t.video.views ?? '?'} vues)`));
    break;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
