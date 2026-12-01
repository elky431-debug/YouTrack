import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { competitorNews } from '@/lib/competitors';
import { LocalRepo } from '@/lib/db/local';
import { renderCompetitorDigest } from '@/lib/email/competitor-digest';
import { setEmailFetchForTests } from '@/lib/email/send';
import { eventRecipients, signResendPayload, verifyResendWebhook } from '@/lib/email/webhook';
import { dailyCompetitorDigests, sendCompetitorDigests } from '@/lib/jobs/competitor-digest';
import { unsubscribeHeaders, unsubscribeUrls, verifyUnsubscribeToken } from '@/lib/unsubscribe';
import { catalog, channel, product, tag, video } from './helpers';

describe('liens de désinscription', () => {
  it('jeton propre à l’abonné et à la liste, en-têtes RFC 8058', () => {
    const urls = unsubscribeUrls('u1', 'concurrents', 'https://tagtout.fr');
    const token = new URL(urls.page).searchParams.get('t')!;
    expect(urls.page).toMatch(/^https:\/\/tagtout\.fr\/desinscription\?u=u1&l=concurrents&t=/);
    expect(urls.oneClick).toMatch(/^https:\/\/tagtout\.fr\/api\/desinscription\?/);
    expect(verifyUnsubscribeToken('u1', token, 'concurrents')).toBe(true);
    expect(verifyUnsubscribeToken('u2', token, 'concurrents')).toBe(false);
    expect(verifyUnsubscribeToken('u1', `${token}x`, 'concurrents')).toBe(false);
    expect(unsubscribeHeaders('u1', 'concurrents', 'https://tagtout.fr')).toEqual({
      'List-Unsubscribe': `<${urls.oneClick}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });
});

function news() {
  const c = catalog({
    channels: [channel('UCcuisine', { title: 'Cuisine & Co' }), channel('UCmaison', { title: 'Maison <script>' })],
    videos: [
      video('v1', 'UCcuisine', { title: 'Test de la friteuse', published_at: '2026-11-28T10:00:00Z', views: 12_400 }),
      video('v2', 'UCmaison', { title: 'Mes pépites', published_at: '2026-11-29T10:00:00Z' }),
    ],
    products: [product('friteuse', { title: 'Friteuse sans huile', price: 89.9 }), product('lampe', { title: 'Lampe LED', price: null })],
    tags: [
      { ...tag('friteuse', 'v1'), first_seen_at: '2026-11-29T05:30:00Z' },
      { ...tag('lampe', 'v2'), first_seen_at: '2026-11-30T05:30:00Z' },
    ],
  });
  const watched = [
    { user_id: 'u1', channel_id: 'UCcuisine', created_at: '2026-11-27T00:00:00Z', seen_at: '2026-11-27T00:00:00Z' },
    { user_id: 'u1', channel_id: 'UCmaison', created_at: '2026-11-27T00:00:00Z', seen_at: '2026-11-27T00:00:00Z' },
  ];
  return competitorNews(c, watched);
}

describe('contenu de l’e-mail', () => {
  it('objet, vidéos, produits, liens, désinscription ; texte échappé, sans pixel de suivi', () => {
    const mail = renderCompetitorDigest(news(), { siteUrl: 'https://tagtout.fr', unsubscribe: 'https://tagtout.fr/desinscription?x=1' });
    expect(mail.subject).toBe('2 de tes concurrents : 2 nouvelles vidéos avec produits');
    expect(mail.html).toContain('Test de la friteuse');
    expect(mail.html).toContain('https://tagtout.fr/app/produits/friteuse');
    expect(mail.html).toContain('89,90');
    expect(mail.html).toContain('Ne plus recevoir ces alertes');
    expect(mail.html).toContain('https://tagtout.fr/desinscription?x=1');
    expect(mail.html).toContain('Maison &lt;script&gt;');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toMatch(/<img/);
    expect(mail.html).not.toMatch(/\bnull\b|undefined|—/);
    expect(mail.text).toContain('Ne plus recevoir ces alertes : https://tagtout.fr/desinscription?x=1');
    expect(renderCompetitorDigest(news().slice(0, 1), { siteUrl: 'https://x.fr', unsubscribe: 'https://x.fr/d' }).subject).toBe('Maison <script> : 1 nouvelle vidéo avec produits');
  });

  it('en anglais pour un abonné américain', () => {
    const mail = renderCompetitorDigest(news(), { siteUrl: 'https://tagtout.fr', unsubscribe: 'https://tagtout.fr/d' }, 'en');
    expect(mail.subject).toBe('2 of your competitors: 2 new videos with products');
    expect(mail.html).toContain('lang="en"');
    expect(mail.html).not.toContain('Ne plus recevoir');
    expect(mail.html).not.toMatch(/\bnull\b|undefined|—/);
  });
});

describe('résumé quotidien des concurrents', () => {
  const sent: Array<{ headers: Record<string, string>; body: Record<string, unknown> }> = [];
  let repo: LocalRepo;

  beforeEach(async () => {
    sent.length = 0;
    setEmailFetchForTests(async (_url, init) => {
      sent.push({ headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) });
      return Response.json({ id: `email_${sent.length}` });
    });
    repo = new LocalRepo(null);
    await repo.upsertChannels([{ id: 'UCcuisine', title: 'Cuisine & Co', url: 'https://www.youtube.com/@cuisine', watched: true }]);
    await repo.upsertVideos([{ id: 'v1', channel_id: 'UCcuisine', title: 'Test de la friteuse', url: 'https://www.youtube.com/watch?v=v1', published_at: new Date().toISOString() }], new Date().toISOString());
    const ids = await repo.upsertProducts([{ key: 'amazon:b0friteuse', title: 'Friteuse', merchant: 'Amazon' }], '2026-11-30T05:30:00Z');
    for (const [email, plan] of [['abonne@exemple.fr', 'tagtout'], ['ancien@exemple.fr', 'aucun'], ['parti@exemple.fr', 'tagtout']] as const) {
      const p = await repo.ensureProfile({ id: email.split('@')[0], email });
      await repo.setProfilePlan(p.id, plan);
    }
    for (const u of ['abonne', 'ancien', 'parti']) await repo.setWatchedCompetitor(u, 'UCcuisine', true);
    await repo.setEmailPreferences('parti', { competitor_alerts: false, unsubscribed_at: '2026-11-30T00:00:00Z' });
    // Vidéo avec produit relevée après la mise en surveillance.
    await new Promise((r) => setTimeout(r, 5));
    await repo.upsertTags([{ product_id: ids.get('amazon:b0friteuse')!, video_id: 'v1' }], new Date().toISOString());
  });
  afterEach(() => setEmailFetchForTests(null));

  it('un e-mail par abonné actif, avec en-têtes de désinscription ; jamais deux le même jour ; rien sans nouveauté', async () => {
    const now = new Date(Date.now() + 120_000);
    const r = await sendCompetitorDigests(repo, { now, pauseMs: 0 });
    expect(r).toMatchObject({ users: 3, sent: 1, skipped: 2, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({ to: ['abonne@exemple.fr'], subject: 'Cuisine & Co : 1 nouvelle vidéo avec produits' });
    expect((sent[0].body.headers as Record<string, string>)['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(sent[0].headers['Idempotency-Key']).toMatch(/^concurrents-abonne-\d{4}-\d{2}-\d{2}$/);
    // Le même jour : déjà envoyé.
    expect((await sendCompetitorDigests(repo, { now, pauseMs: 0 })).sent).toBe(0);
    // Le lendemain : la vidéo est déjà partie, pas d'e-mail vide.
    expect((await sendCompetitorDigests(repo, { now: new Date(now.getTime() + 86_400_000), pauseMs: 0 })).sent).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it('une seule fois par jour, à partir de 8 h (Paris)', async () => {
    expect(await dailyCompetitorDigests(repo, new Date('2026-11-30T06:30:00Z'))).toBeNull(); // 7 h 30 à Paris
    // Après 8 h à Paris, quelle que soit l'heure à laquelle le test tourne (le repère du résumé suit l'horloge réelle).
    const parisHour = (d: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(d));
    let later = new Date(Math.max(Date.now() + 120_000, Date.parse('2026-11-30T07:30:00Z')));
    while (parisHour(later) < 8) later = new Date(later.getTime() + 3_600_000);
    const first = await dailyCompetitorDigests(repo, later);
    expect(first?.users).toBe(3);
    expect(await dailyCompetitorDigests(repo, new Date(later.getTime() + 15 * 60_000))).toBeNull();
  });

  it('échec de Resend : noté, vidéos gardées pour le résumé suivant', async () => {
    setEmailFetchForTests(async () => Response.json({ message: 'domaine non vérifié' }, { status: 403 }));
    const now = new Date(Date.now() + 120_000);
    expect(await sendCompetitorDigests(repo, { now, pauseMs: 0 })).toMatchObject({ sent: 0, failed: 1 });
    expect(await repo.lastDigestAt('abonne', 'concurrents')).toBeNull();
    const [digest] = await repo.listDigests({ sinceDay: '2026-01-01' });
    expect(digest).toMatchObject({ status: 'echec', message: expect.stringMatching(/HTTP 403 domaine non vérifié/) });
  });
});

describe('webhook Resend (rebonds et plaintes)', () => {
  const secret = `whsec_${Buffer.from('cle-de-test-resend').toString('base64')}`;
  const body = JSON.stringify({ type: 'email.bounced', data: { email_id: 'e1', to: ['Abonne@Exemple.fr'] } });
  const now = Date.parse('2026-11-30T10:00:00Z');
  const headers = (sig: string, ts = String(now / 1000)) => new Headers({ 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` });

  it('signature Svix vérifiée, adresses lues', () => {
    const event = verifyResendWebhook(body, headers(signResendPayload(secret, 'msg_1', now / 1000, body)), secret, now);
    expect(event.type).toBe('email.bounced');
    expect(eventRecipients(event)).toEqual(['abonne@exemple.fr']);
    expect(() => verifyResendWebhook(body, headers('faux'), secret, now)).toThrow(/signature/);
    expect(() => verifyResendWebhook(body, headers(signResendPayload(secret, 'msg_1', now / 1000 - 3600, body), String(now / 1000 - 3600)), secret, now)).toThrow(/horodatage/);
    expect(() => verifyResendWebhook(body, headers('x'), '', now)).toThrow(/RESEND_WEBHOOK_SECRET/);
  });
});
