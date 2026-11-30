import { describe, expect, it } from 'vitest';
import { categorize } from '@/lib/categories';
import { merchantName, productKey } from '@/lib/merchants';
import { channelKey, parseChannelUrl, parseVideoId } from '@/lib/youtube-urls';

describe('adresses YouTube', () => {
  it('chaînes', () => {
    expect(parseChannelUrl('https://www.youtube.com/@LesTests/videos')).toEqual({ kind: 'handle', handle: '@LesTests', url: 'https://www.youtube.com/@LesTests' });
    expect(parseChannelUrl('youtube.com/channel/UC1234567890123456789012')).toMatchObject({ kind: 'id', id: 'UC1234567890123456789012' });
    expect(parseChannelUrl('m.youtube.com/c/MaChaine')).toMatchObject({ kind: 'legacy', name: 'MaChaine' });
    expect(parseChannelUrl('@pseudo')).toMatchObject({ kind: 'handle', handle: '@pseudo' });
    expect(parseChannelUrl('https://example.com/@x')).toBeNull();
    expect(parseChannelUrl('n’importe quoi')).toBeNull();
    expect(channelKey(parseChannelUrl('@Pseudo')!)).toBe('@pseudo');
  });

  it('vidéos', () => {
    expect(parseVideoId('https://www.youtube.com/watch?v=abcdefghijk&t=3')).toBe('abcdefghijk');
    expect(parseVideoId('https://youtube.com/shorts/abcdefghijk?feature=share')).toBe('abcdefghijk');
    expect(parseVideoId('https://youtu.be/abcdefghijk')).toBe('abcdefghijk');
    expect(parseVideoId('abcdefghijk')).toBe('abcdefghijk');
    expect(parseVideoId('Test gourde')).toBeNull();
  });
});

describe('marchands et catégories', () => {
  it('nom du marchand à partir du domaine ou du nom', () => {
    expect(merchantName(null, 'https://amzn.to/3abc')).toBe('Amazon');
    expect(merchantName('leroymerlin.fr', null)).toBe('Leroy Merlin');
    expect(merchantName('Boulanger', null)).toBe('Boulanger');
    expect(merchantName(null, 'https://www.fnac.com/x')).toBe('fnac.com');
  });

  it('même produit reconnu par son ASIN, quelle que soit l’adresse', () => {
    const a = productKey({ merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0ABCDEFGH?tag=a', title: 'x' });
    const b = productKey({ merchant: 'Amazon', url: 'https://www.amazon.fr/Friteuse/dp/B0ABCDEFGH/ref=sr', title: 'y' });
    expect(a).toBe('amazon:b0abcdefgh');
    expect(b).toBe(a);
    expect(productKey({ merchant: 'Cdiscount', url: null, externalId: 'ABC', title: 'z' })).toBe('cdiscount:abc');
  });

  it('catégorie déduite du titre, accents compris', () => {
    expect(categorize('Écouteurs sans fil à réduction de bruit')).toBe('High-tech');
    expect(categorize('Friteuse sans huile 8 L')).toBe('Cuisine');
    expect(categorize('Tondeuse à barbe')).toBe('Beauté');
    expect(categorize('Truc mystère', { merchant: 'Leroy Merlin' })).toBe('Bricolage');
    expect(categorize('Truc', { given: 'Jardin' })).toBe('Jardin');
  });
});
