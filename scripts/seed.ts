import './load-env';
import { addDays, daysBetween, parisDay } from '@/lib/dates';
import { getLocalRepo } from '@/lib/db';
import { emptyLocalData } from '@/lib/db/local';
import { isLocalMode, LOCAL_ADMIN_EMAIL } from '@/lib/env';
import { SAMPLE_CHANNELS, sampleChannelId, sampleVideosForChannel, viewsAtAge } from '@/lib/data/sample';
import { ingestTags } from '@/lib/jobs/ingest';
import { DAILY_JOB, recomputeGains } from '@/lib/jobs/refresh';

/**
 * Mode local uniquement : remplit la base JSON avec 12 chaînes d'exemple, 30 jours de vues, un compte admin et un
 * compte abonné de démonstration (connexion par le lien affiché à l'écran).
 */
async function main() {
  if (!isLocalMode()) throw new Error('Le seed ne tourne qu’en mode local (sans clés Supabase).');
  const repo = getLocalRepo();
  const today = parisDay();
  const data = emptyLocalData();
  const now = new Date().toISOString();
  const adminId = '00000000-0000-4000-8000-000000000001';
  const demoId = '00000000-0000-4000-8000-000000000002';
  data.users.push({ id: adminId, email: LOCAL_ADMIN_EMAIL, created_at: now }, { id: demoId, email: 'demo@tagtout.local', created_at: now });
  data.profiles.push(
    { id: adminId, email: LOCAL_ADMIN_EMAIL, plan: 'aucun', created_at: now },
    { id: demoId, email: 'demo@tagtout.local', plan: 'fondateur', created_at: now },
  );
  data.subscriptions.push({
    id: 'simule_demo',
    user_id: demoId,
    plan: 'fondateur',
    status: 'active',
    provider: 'simule',
      market: 'FR',
    current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    cancel_at_period_end: false,
    created_at: now,
    updated_at: now,
  });
  repo.replaceAll(data);

  await repo.upsertChannels(
    SAMPLE_CHANNELS.map((c) => ({
      id: sampleChannelId(c.handle),
      handle: c.handle,
      title: c.title,
      url: `https://www.youtube.com/${c.handle}`,
      subscribers: c.subscribers,
      watched: true,
      source: 'admin' as const,
      country: 'FR',
    })),
  );

  const videos = SAMPLE_CHANNELS.flatMap((c) => sampleVideosForChannel({ url: `https://www.youtube.com/${c.handle}`, handle: c.handle, title: c.title }, today));
  const start = addDays(today, -30);
  for (let i = 0; i <= 30; i++) {
    const day = addDays(start, i);
    const tags = videos
      .filter((v) => v.publishedDay <= day)
      .flatMap((v) => v.tag.map((t) => ({ ...t, video: { ...t.video, views: viewsAtAge(v.plateau, daysBetween(v.publishedDay, day)) } })));
    await ingestTags(repo, tags, { today: day, nowIso: `${day}T06:00:00.000Z` });
  }
  for (const c of SAMPLE_CHANNELS) await repo.updateChannel(sampleChannelId(c.handle), { last_scraped_at: now, last_run_status: 'termine' });
  const gains = await recomputeGains(repo, today);

  const run = await repo.startCronRun(DAILY_JOB);
  await repo.finishCronRun(run.id, 'ok', { day: today, provider: 'exemple', runs: [], gains, message: 'Données d’exemple (npm run seed).' });

  // Quelques commissions saisies par le compte de démonstration.
  const catalog = await repo.loadCatalog();
  const some = catalog.products.slice(0, 4);
  const rows = some.flatMap((p, i) =>
    [0, 1, 2].map((k) => {
      const tag = catalog.tags.find((t) => t.product_id === p.id);
      const video = catalog.videos.find((v) => v.id === tag?.video_id) ?? null;
      const sales = Math.round((p.price ?? 30) * (2 + ((i + k) % 4)) * 100) / 100;
      return {
        user_id: demoId,
        day: addDays(today, -(k * 9 + i)),
        product_id: p.id,
        product_label: p.title,
        video_id: video?.id ?? null,
        video_label: video?.title ?? null,
        merchant: p.merchant,
        commission: Math.round(sales * (0.03 + 0.01 * (i % 3)) * 100) / 100,
        sales_amount: sales,
        quantity: 2 + ((i + k) % 4),
        // Exemple : la dernière ligne de chaque produit est un revenu indirect (autre produit acheté après un clic).
        kind: k === 2 ? ('indirect' as const) : ('direct' as const),
        source: 'manuel' as const,
      };
    }),
  );
  await repo.addEarnings(rows);

  const d = repo.dump();
  console.log(`Base locale prête : ${d.channels.length} chaînes, ${d.videos.length} vidéos, ${d.products.length} produits, ${d.daily_views.length} relevés de vues.`);
  console.log(`Comptes : ${LOCAL_ADMIN_EMAIL} (admin) et demo@tagtout.local (abonné fondateur). Connexion par le lien affiché sur /connexion.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
