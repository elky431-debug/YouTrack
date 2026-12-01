import { describe, expect, it } from 'vitest';
import { cardRows } from '@/lib/landing/rows';
import { SAMPLE_PRODUCT_URLS } from '@/lib/data/sample';
import type { Catalog, Channel, Product, Video } from '@/lib/db/types';
import { ILLUSTRATION_CARDS, LANDING_SKIP, hasValidImageUrl, mixCategories, pickLandingCards } from '@/lib/landing-cards';
import { parseParcours } from '@/lib/landing/parcours';
import { en } from '@/lib/i18n/messages/en';
import { fr } from '@/lib/i18n/messages/fr';
import { existsSync } from 'node:fs';
import path from 'node:path';

const TODAY = '2026-12-01';

function catalog(count: number): Catalog {
  const channel = { id: 'UC1', title: 'Chaîne', watched: true, market: 'FR' } as unknown as Channel;
  const products: Product[] = [];
  const videos: Video[] = [];
  const tags: Catalog['tags'] = [];
  for (let i = 0; i < count; i++) {
    products.push({
      id: `p${i}`,
      title: `Produit ${i}`,
      url: `https://www.amazon.fr/dp/B0TEST${String(i).padStart(4, '0')}`,
      image_url: `https://m.media-amazon.com/images/I/${i}.jpg`,
      price: 20 + i,
      currency: 'EUR',
      category: i % 2 ? 'Maison' : 'Cuisine',
      merchant: 'Amazon',
      market: 'FR',
    } as unknown as Product);
    videos.push({ id: `v${i}`, channel_id: 'UC1', views: 1000 * (count - i), views_gain_7d: 1000 * (count - i), published_at: '2026-11-28T10:00:00Z', is_short: true } as unknown as Video);
    tags.push({ video_id: `v${i}`, product_id: `p${i}` } as Catalog['tags'][number]);
  }
  return { channels: [channel], videos, products, tags, history: [] } as unknown as Catalog;
}

describe('cartes de l’accueil', () => {
  it('retire le top 5 (réservé aux abonnés) et garde des photos valides', () => {
    const cards = pickLandingCards(catalog(30), 'FR', { today: TODAY });
    expect(cards.length).toBe(30 - LANDING_SKIP);
    const ids = new Set(cards.map((c) => c.id));
    for (let i = 0; i < LANDING_SKIP; i++) expect(ids.has(`p${i}`)).toBe(false);
    expect(cards.every((c) => hasValidImageUrl(c.image))).toBe(true);
  });

  it('jamais de données d’exemple présentées comme réelles', () => {
    const sample = catalog(30);
    // Une adresse d'exemple connue suffit à écarter tout le catalogue.
    sample.products[0].url = [...SAMPLE_PRODUCT_URLS][0];
    expect(pickLandingCards(sample, 'FR', { today: TODAY })).toEqual([]);
  });

  it('mélange les catégories', () => {
    const mixed = mixCategories([
      { id: 'a', category: 'Cuisine' },
      { id: 'b', category: 'Cuisine' },
      { id: 'c', category: 'Maison' },
    ]);
    expect(mixed.map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('refuse les images hors domaines autorisés', () => {
    expect(hasValidImageUrl('https://m.media-amazon.com/images/I/x.jpg')).toBe(true);
    expect(hasValidImageUrl('http://m.media-amazon.com/images/I/x.jpg')).toBe(false);
    expect(hasValidImageUrl('https://exemple.invalid/x.jpg')).toBe(false);
  });

  it('cartes d’illustration : 36 photos présentes, noms en deux langues, aucun chiffre', () => {
    expect(ILLUSTRATION_CARDS).toHaveLength(36);
    for (const c of ILLUSTRATION_CARDS) {
      expect(existsSync(path.join(process.cwd(), 'public', c.image))).toBe(true);
      expect(c.name.fr && c.name.en).toBeTruthy();
      expect([c.price, c.views7, c.gain]).toEqual([null, null, null]);
    }
  });

  it('les rangées parcourent tous les produits avant de se répéter', () => {
    const items = Array.from({ length: 36 }, (_, i) => i);
    const rows = cardRows(items);
    expect(rows).toHaveLength(6);
    expect(new Set(rows.flat().slice(0, 36)).size).toBe(36);
  });
});

describe('parcours et textes de l’accueil', () => {
  it('lit ?espace= sans accepter n’importe quoi', () => {
    expect(parseParcours('marque')).toBe('marque');
    expect(parseParcours(['createur'])).toBe('createur');
    expect(parseParcours('vendeur')).toBeNull();
    expect(parseParcours(undefined)).toBeNull();
  });

  it('mêmes onglets en français et en anglais', () => {
    for (const p of ['createur', 'marque'] as const) {
      expect(en.landing.features[p].map((f) => f.id)).toEqual(fr.landing.features[p].map((f) => f.id));
      expect(en.landing.faq[p]).toHaveLength(fr.landing.faq[p].length);
    }
  });
});
