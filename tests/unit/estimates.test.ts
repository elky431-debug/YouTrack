import { describe, expect, it } from 'vitest';
import { categorize, categoryFromMarketplace } from '@/lib/categories';
import { DEFAULT_COMMISSION_RATES, estimateGainPerSale, getCommissionRates, mergeRates, parseRate, setCommissionRates } from '@/lib/commission';
import { parseEarningKind, parseEarningsCsv } from '@/lib/csv';
import { LocalRepo } from '@/lib/db/local';
import type { Earning } from '@/lib/db/types';
import { summarizeEarnings } from '@/lib/earnings';
import { rankProducts } from '@/lib/ranking';
import {
  compileSensitiveRules,
  DEFAULT_SENSITIVE_RULES,
  formatSensitiveRules,
  getSensitiveRules,
  parseSensitiveRules,
  sensitiveCategory,
  setSensitiveRules,
} from '@/lib/sensitive';
import { catalog, channel, product, tag, video } from './helpers';

describe('gain estimé par vente', () => {
  const fr = DEFAULT_COMMISSION_RATES.FR;
  const us = DEFAULT_COMMISSION_RATES.US;

  it('prix × taux de la catégorie, par pays ; rien sans prix', () => {
    expect(estimateGainPerSale({ price: 89.9, category: 'Cuisine' }, us)).toEqual({ amount: 4.05, rate: 4.5 });
    expect(estimateGainPerSale({ price: 30, category: 'Santé' }, us)).toEqual({ amount: 0.3, rate: 1 });
    expect(estimateGainPerSale({ price: 100, category: 'Mode' }, fr)).toEqual({ amount: fr.Mode, rate: fr.Mode });
    // Catégorie inconnue : taux « Autre ».
    expect(estimateGainPerSale({ price: 100, category: null }, us)?.rate).toBe(us.Autre);
    expect(estimateGainPerSale({ price: null, category: 'Cuisine' }, us)).toBeNull();
    expect(estimateGainPerSale({ price: 0, category: 'Cuisine' }, us)).toBeNull();
  });

  it('taux saisis dans l’admin : lus, bornés, par pays', async () => {
    expect(parseRate('4,5 %')).toBe(4.5);
    expect(parseRate('80')).toBeNull();
    expect(parseRate('abc')).toBeNull();
    expect(mergeRates({ Cuisine: '6', Maison: 'n’importe quoi' }, 'FR')).toMatchObject({ Cuisine: 6, Maison: fr.Maison });
    const repo = new LocalRepo(null);
    await setCommissionRates(repo, 'US', { Cuisine: 5 });
    expect((await getCommissionRates(repo, 'US')).Cuisine).toBe(5);
    expect((await getCommissionRates(repo, 'FR')).Cuisine).toBe(fr.Cuisine);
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
    expect(r[0].gain).toEqual({ amount: 9, rate: 4.5 });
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
