import { describe, expect, it } from 'vitest';
import { categorize, categoryFromMarketplace } from '@/lib/categories';
import { DEFAULT_COMMISSION_RATES, estimateGainPerSale, getCommissionRates, mergeRates, parseRate, rateKeyFor, setCommissionRates } from '@/lib/commission';
import { parseEarningKind, parseEarningsCsv } from '@/lib/csv';
import { LocalRepo } from '@/lib/db/local';
import type { Earning } from '@/lib/db/types';
import { summarizeEarnings } from '@/lib/earnings';
import { rankProducts } from '@/lib/ranking';
import {
  compileSensitiveRules,
  DEFAULT_SENSITIVE_RULES,
  formatSensitiveRules,
  getFlagRules,
  getSensitiveRules,
  isPromotionBanned,
  productFlags,
  setProhibitedRules,
  parseSensitiveRules,
  sensitiveCategory,
  setSensitiveRules,
} from '@/lib/sensitive';
import { catalog, channel, product, tag, video } from './helpers';

describe('gain estimé par vente', () => {
  const fr = DEFAULT_COMMISSION_RATES.FR;
  const us = DEFAULT_COMMISSION_RATES.US;

  const p = (title: string, price: number | null, category: string | null, marketplace_category: string | null = null) => ({ title, price, category, marketplace_category });

  it('prix × taux de la catégorie, par pays ; rien sans prix', () => {
    expect(estimateGainPerSale(p('Friteuse sans huile', 89.9, 'Cuisine'), us)).toEqual({ amount: 4.05, rate: 4.5, basis: 'Cuisine' });
    expect(estimateGainPerSale(p('Pistolet de massage', 30, 'Santé'), us)).toEqual({ amount: 0.3, rate: 1, basis: 'Santé' });
    expect(estimateGainPerSale(p('Sweat à capuche', 40, 'Mode'), fr)).toEqual({ amount: 2.4, rate: 6, basis: 'Mode' });
    // Catégorie inconnue : taux « Autre » (3 % en France).
    expect(estimateGainPerSale(p('Objet', 100, null), fr)).toMatchObject({ rate: 3, basis: 'Autre' });
    expect(estimateGainPerSale(p('Friteuse', null, 'Cuisine'), us)).toBeNull();
    expect(estimateGainPerSale(p('Friteuse', 0, 'Cuisine'), us)).toBeNull();
  });

  it('barème officiel Amazon.fr', () => {
    expect(fr).toMatchObject({ Mode: 6, Cuisine: 5, Maison: 5, Bricolage: 5, Beauté: 4, Santé: 4, Sport: 4, 'High-tech': 2.5, Autre: 3, Jardin: 3 });
    expect(fr).toMatchObject({ Livres: 5, Bijoux: 5, Kindle: 5, 'Musique (CD, vinyles)': 5, Handmade: 5, Luxe: 6, Bagages: 4 });
    expect(fr).toMatchObject({ 'Gros électroménager': 2.5, Épicerie: 1, 'Consoles et jeux vidéo': 1, 'Cartes cadeaux': 0 });
  });

  it('rayons particuliers : rayon Amazon ou titre, avant la catégorie', () => {
    expect(rateKeyFor(p('Carte cadeau Amazon.fr 50 €', 50, 'Autre'))).toBe('Cartes cadeaux');
    expect(estimateGainPerSale(p('Carte cadeau Amazon.fr', 50, 'Autre'), fr)).toMatchObject({ amount: 0, rate: 0 });
    expect(rateKeyFor(p('Console PS5 Slim édition standard', 449, 'High-tech'))).toBe('Consoles et jeux vidéo');
    expect(rateKeyFor(p('Manette sans fil', 59, 'High-tech', 'Jeux vidéo'))).toBe('Consoles et jeux vidéo');
    expect(rateKeyFor(p('Lave-linge hublot 9 kg', 399, 'Maison'))).toBe('Gros électroménager');
    expect(rateKeyFor(p('Café en grains 1 kg', 15, 'Autre', 'Epicerie'))).toBe('Épicerie');
    expect(rateKeyFor(p('Le Petit Prince (broché)', 8, 'Autre'))).toBe('Livres');
    expect(rateKeyFor(p('Collier argent pendentif cœur', 30, 'Mode'))).toBe('Bijoux');
    expect(rateKeyFor(p('Collier pour chien réglable', 12, 'Animaux'))).toBe('Animaux');
    expect(rateKeyFor(p('Valise cabine rigide 55 cm', 80, 'Autre'))).toBe('Bagages');
    expect(rateKeyFor(p('Crème visage', 120, 'Beauté', 'Luxe Beauté'))).toBe('Luxe');
    expect(rateKeyFor(p('Liseuse Kindle Paperwhite', 160, 'High-tech'))).toBe('Kindle');
    expect(rateKeyFor(p('PC portable 15 pouces', 600, 'High-tech'))).toBe('Informatique');
    // « Livré avec » n'est pas un livre ; une console d'entrée (meuble) n'est pas une console de jeux.
    expect(rateKeyFor(p('Lampe LED livrée avec ampoule', 20, 'Maison'))).toBe('Maison');
    expect(rateKeyFor(p('Console d’entrée en bois', 90, 'Maison'))).toBe('Maison');
  });

  it('taux saisis dans l’admin : lus, bornés, par pays', async () => {
    expect(parseRate('4,5 %')).toBe(4.5);
    expect(parseRate('80')).toBeNull();
    expect(parseRate('abc')).toBeNull();
    expect(mergeRates({ Cuisine: '6', Maison: 'n’importe quoi', Livres: '4,5' }, 'FR')).toMatchObject({ Cuisine: 6, Maison: fr.Maison, Livres: 4.5 });
    const repo = new LocalRepo(null);
    await setCommissionRates(repo, 'US', { Cuisine: 5 });
    expect((await getCommissionRates(repo, 'US')).Cuisine).toBe(5);
    expect((await getCommissionRates(repo, 'FR')).Cuisine).toBe(fr.Cuisine);
    // Seuls les écarts au barème de départ sont gardés ; « Revenir aux taux de départ » n'en garde aucun.
    expect(await repo.getSetting('commission:bareme:US')).toEqual({ Cuisine: 5 });
    await setCommissionRates(repo, 'US', DEFAULT_COMMISSION_RATES.US);
    expect(await repo.getSetting('commission:bareme:US')).toEqual({});
  });

  it('tri « Gain estimé par vente » : le plus élevé d’abord, produits sans prix à la fin', () => {
    const c = catalog({
      channels: [channel('A')],
      videos: [video('v1', 'A', { views_gain_7d: 5000 }), video('v2', 'A', { views_gain_7d: 10 }), video('v3', 'A', { views_gain_7d: 900 })],
      products: [product('cher', { price: 200, category: 'Cuisine' }), product('sansprix', { price: null }), product('petit', { price: 20, category: 'Mode' })],
      tags: [tag('sansprix', 'v1'), tag('cher', 'v2'), tag('petit', 'v3')],
    });
    const r = rankProducts(c, { period: 7, format: 'tous', sort: 'gain', rates: us }, '2026-11-29');
    expect(r.map((x) => x.product.id)).toEqual(['cher', 'petit', 'sansprix']);
    expect(r[0].gain).toEqual({ amount: 9, rate: 4.5, basis: 'Cuisine' });
    expect(r[2].gain).toBeNull();
  });

  it('catégories des titres et rayons américains', () => {
    expect(categorize('COSORI Air Fryer 5.8QT')).toBe('Cuisine');
    expect(categorize('DEWALT 20V Max Cordless Drill')).toBe('Bricolage');
    expect(categorize('Laneige Lip Sleeping Mask, lip gloss')).toBe('Beauté');
    expect(categorize('Dog Chew Toys for Aggressive Chewers')).toBe('Animaux');
    expect(categorize('Friteuse sans huile 8 L')).toBe('Cuisine');
    expect(categoryFromMarketplace('Health & Household')).toBe('Santé');
    expect(categoryFromMarketplace('Tools & Home Improvement')).toBe('Bricolage');
  });
});

describe('catégories sensibles', () => {
  const rules = compileSensitiveRules(DEFAULT_SENSITIVE_RULES);

  it('santé, compléments, nicotine, finance, médicaments ; en français et en anglais', () => {
    expect(sensitiveCategory({ title: 'Pistolet de massage', category: 'Santé', marketplace_category: null }, rules)).toBe('Santé');
    expect(sensitiveCategory({ title: 'Magnésium marin 300 mg, 120 gélules', category: 'Autre', marketplace_category: null }, rules)).toBe('Compléments alimentaires');
    expect(sensitiveCategory({ title: 'Vitamin D3 Gummies', category: 'Autre', marketplace_category: null }, rules)).toBe('Compléments alimentaires');
    expect(sensitiveCategory({ title: 'Cigarette électronique rechargeable', category: 'High-tech', marketplace_category: null }, rules)).toBe('Nicotine');
    expect(sensitiveCategory({ title: 'Ledger Nano X, portefeuille crypto', category: 'High-tech', marketplace_category: null }, rules)).toBe('Finance');
    expect(sensitiveCategory({ title: 'Doliprane 1000 mg', category: 'Autre', marketplace_category: null }, rules)).toBe('Médicaments');
    // Rayon Amazon : « Hygiène et Santé ».
    expect(sensitiveCategory({ title: 'Brosse à dents électrique', category: 'Autre', marketplace_category: 'Hygiène et Santé' }, rules)).toBe('Santé');
  });

  it('pas de faux positifs sur les mots proches', () => {
    expect(sensitiveCategory({ title: 'Friteuse sans huile 8 L', category: 'Cuisine', marketplace_category: 'Cuisine et Maison' }, rules)).toBeNull();
    expect(sensitiveCategory({ title: 'Cartes Pokémon à collectionner', category: 'Enfants', marketplace_category: null }, rules)).toBeNull();
    expect(sensitiveCategory({ title: 'Apple AirPods Pro', category: 'High-tech', marketplace_category: null }, rules)).toBeNull();
  });

  it('liste modifiable dans l’admin : « Nom : mot, mot » par ligne', async () => {
    const parsed = parseSensitiveRules('Alcool : vin, bière\n\nParis sportifs\n');
    expect(parsed).toEqual([
      { label: 'Alcool', keywords: ['vin', 'bière'] },
      { label: 'Paris sportifs', keywords: [] },
    ]);
    expect(parseSensitiveRules(formatSensitiveRules(DEFAULT_SENSITIVE_RULES))).toEqual(DEFAULT_SENSITIVE_RULES);
    const compiled = compileSensitiveRules(parsed);
    expect(sensitiveCategory({ title: 'Coffret de bières artisanales', category: 'Autre', marketplace_category: null }, compiled)).toBe('Alcool');
    expect(sensitiveCategory({ title: 'Guide des paris sportifs', category: 'Autre', marketplace_category: null }, compiled)).toBe('Paris sportifs');
    const repo = new LocalRepo(null);
    expect(await getSensitiveRules(repo)).toEqual(DEFAULT_SENSITIVE_RULES);
    await setSensitiveRules(repo, parsed);
    expect(await getSensitiveRules(repo)).toEqual(parsed);
  });
});

describe('promotion interdite en France', () => {
  it('nicotine : badge rouge en France, rappel FTC seulement aux États-Unis', async () => {
    const repo = new LocalRepo(null);
    const rules = await getFlagRules(repo);
    const vape = { title: 'Cigarette électronique kit débutant', category: 'High-tech', marketplace_category: null };
    const pouches = { title: 'Sachets de nicotine menthe 20 pièces', category: 'Autre', marketplace_category: null };
    const charger = { title: 'Chargeur allume-cigarette USB-C 60 W', category: 'Auto', marketplace_category: null };
    expect(productFlags(vape, 'FR', rules)).toEqual({ prohibited: 'Nicotine', sensitive: null });
    expect(productFlags(pouches, 'FR', rules).prohibited).toBe('Nicotine');
    expect(productFlags(vape, 'US', rules)).toEqual({ prohibited: null, sensitive: 'Nicotine' });
    expect(productFlags(charger, 'FR', rules)).toEqual({ prohibited: null, sensitive: null });
    expect(isPromotionBanned(vape, 'FR', rules)).toBe(true);
    expect(isPromotionBanned(vape, 'US', rules)).toBe(false);
  });

  it('exclus des produits gagnants français (et du tri par gain), liste modifiable', async () => {
    const repo = new LocalRepo(null);
    const c = catalog({
      channels: [channel('A')],
      videos: [video('v1', 'A', { views_gain_7d: 9000 }), video('v2', 'A', { views_gain_7d: 100 })],
      products: [product('vape', { title: 'E-liquide fraise 10 ml', price: 6 }), product('friteuse', { title: 'Friteuse sans huile', price: 90, category: 'Cuisine' })],
      tags: [tag('vape', 'v1'), tag('friteuse', 'v2')],
    });
    let rules = await getFlagRules(repo);
    const exclude = (x: Parameters<typeof isPromotionBanned>[0]) => isPromotionBanned(x, 'FR', rules);
    expect(rankProducts(c, { period: 7, format: 'tous', sort: 'gain', rates: DEFAULT_COMMISSION_RATES.FR, exclude }, '2026-11-29').map((x) => x.product.id)).toEqual(['friteuse']);
    expect(rankProducts(c, { period: 7, format: 'tous' }, '2026-11-29').map((x) => x.product.id)).toEqual(['vape', 'friteuse']);
    await setProhibitedRules(repo, parseSensitiveRules('Alcool : bière'));
    rules = await getFlagRules(repo);
    expect(isPromotionBanned({ title: 'E-liquide fraise', category: 'Autre', marketplace_category: null }, 'FR', rules)).toBe(false);
    expect(isPromotionBanned({ title: 'Bière blonde', category: 'Autre', marketplace_category: null }, 'FR', rules)).toBe(true);
  });
});

describe('revenus directs et indirects', () => {
  const row = (commission: number, kind: Earning['kind'], day = '2026-11-20'): Earning => ({
    id: `${commission}-${kind}`,
    user_id: 'u1',
    day,
    product_id: null,
    product_label: 'Produit',
    video_id: null,
    video_label: null,
    merchant: 'Amazon',
    commission,
    sales_amount: null,
    quantity: null,
    kind,
    source: 'manuel',
    created_at: '2026-11-20T10:00:00Z',
  });

  it('total = directs + indirects', () => {
    const s = summarizeEarnings([row(4.2, 'direct'), row(2.4, 'direct'), row(0.45, 'indirect')], '2026-11-30');
    expect(s).toMatchObject({ total: 7.05, direct: 6.6, indirect: 0.45 });
  });

  it('CSV : colonne « type », direct par défaut', () => {
    expect(parseEarningKind('Indirect')).toBe('indirect');
    expect(parseEarningKind('indirecte')).toBe('indirect');
    expect(parseEarningKind('autre produit')).toBe('indirect');
    expect(parseEarningKind('Direct')).toBe('direct');
    expect(parseEarningKind('')).toBe('direct');
    const r = parseEarningsCsv('date;produit;commission;type\n12/11/2026;Friteuse;4,20;direct\n13/11/2026;Coque;0,45;indirect\n14/11/2026;Lampe;1,10;\n');
    expect(r.rows.map((x) => x.kind)).toEqual(['direct', 'indirect', 'direct']);
    expect(parseEarningsCsv('date;produit;commission\n12/11/2026;Friteuse;4,20\n').rows[0].kind).toBe('direct');
  });
});
