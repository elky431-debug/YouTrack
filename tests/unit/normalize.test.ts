import { describe, expect, it } from 'vitest';
import { normalizeItem, normalizeItems, parseCount, parseDuration, parsePrice } from '@/lib/data/normalize';

describe('lecture des lignes Apify', () => {
  it('ligne par produit, à plat', () => {
    const [t] = normalizeItem({
      videoId: 'abcdefghijk',
      videoUrl: 'https://www.youtube.com/shorts/abcdefghijk',
      videoTitle: 'Je teste la friteuse',
      viewCount: '12,4 k vues',
      channelId: 'UC1234567890123456789012',
      channelName: 'Les tests',
      channelUrl: 'https://www.youtube.com/@lestests',
      productTitle: 'Friteuse 8 L',
      price: '129,99 €',
      merchant: 'amazon.fr',
      productUrl: 'https://www.amazon.fr/dp/B0ABCDEFGH?tag=x',
    });
    expect(t.video).toMatchObject({ id: 'abcdefghijk', isShort: true, views: 12400, title: 'Je teste la friteuse' });
    expect(t.video.channel).toMatchObject({ id: 'UC1234567890123456789012', handle: '@lestests', title: 'Les tests' });
    expect(t.product).toMatchObject({ title: 'Friteuse 8 L', price: 129.99, currency: 'EUR', merchant: 'amazon.fr', url: 'https://www.amazon.fr/dp/B0ABCDEFGH?tag=x' });
  });

  it('ligne par vidéo, avec un tableau de produits', () => {
    const tags = normalizeItem({
      id: 'abcdefghijk',
      title: 'Ma routine',
      views: 5000,
      duration: 'PT8M3S',
      channel: { id: 'UC1234567890123456789012', name: 'Chaîne', url: 'https://www.youtube.com/channel/UC1234567890123456789012' },
      products: [
        { title: 'Lisseur', price: { value: 49.9, currency: 'EUR' }, retailer: 'Cdiscount' },
        { name: 'Sérum', price: 19 },
      ],
    });
    expect(tags).toHaveLength(2);
    expect(tags[0].video).toMatchObject({ id: 'abcdefghijk', isShort: false, views: 5000, title: 'Ma routine' });
    expect(tags[0].video.channel.title).toBe('Chaîne');
    expect(tags[0].product).toMatchObject({ title: 'Lisseur', price: 49.9, merchant: 'Cdiscount' });
    expect(tags[1].product).toMatchObject({ title: 'Sérum', price: 19 });
  });

  it('objets imbriqués video / product', () => {
    const [t] = normalizeItem({ video: { url: 'https://youtu.be/abcdefghijk', title: 'T' }, product: { productName: 'Perceuse', store: 'Leroy Merlin' } });
    expect(t.video.id).toBe('abcdefghijk');
    expect(t.product).toMatchObject({ title: 'Perceuse', merchant: 'Leroy Merlin' });
  });

  it('ignore les lignes sans vidéo ou sans produit', () => {
    expect(normalizeItems([{ foo: 1 }, { videoId: 'abcdefghijk', title: 'sans produit' }, null])).toEqual({ tags: [], skipped: 3 });
  });

  it('nombres, prix et durées', () => {
    expect(parseCount('1,2 M de vues')).toBe(1_200_000);
    expect(parseCount('3.4M views')).toBe(3_400_000);
    expect(parseCount('12 345 vues')).toBe(12345);
    expect(parseCount('12K')).toBe(12000);
    expect(parsePrice('$19.99')).toEqual({ price: 19.99, currency: 'USD' });
    expect(parsePrice('24,90 EUR')).toEqual({ price: 24.9, currency: 'EUR' });
    expect(parseDuration('PT1M5S')).toBe(65);
    expect(parseDuration('1:02:03')).toBe(3723);
  });
});
