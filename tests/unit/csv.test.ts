import { describe, expect, it } from 'vitest';
import { detectColumns, parseAmount, parseCsv, parseDate, parseEarningsCsv } from '@/lib/csv';

describe('CSV', () => {
  it('reconnaît le point-virgule et les guillemets', () => {
    expect(parseCsv('a;b\n"x;y";"il dit ""oui"""\n')).toEqual([
      ['a', 'b'],
      ['x;y', 'il dit "oui"'],
    ]);
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('lit les montants français et anglais', () => {
    expect(parseAmount('1 234,56 €')).toBe(1234.56);
    expect(parseAmount('1,234.56')).toBe(1234.56);
    expect(parseAmount('4,2')).toBe(4.2);
    expect(parseAmount('-3,10')).toBe(-3.1);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });

  it('lit les dates (jour/mois/année)', () => {
    expect(parseDate('2026-11-12')).toBe('2026-11-12');
    expect(parseDate('12/11/2026')).toBe('2026-11-12');
    expect(parseDate('12/11/26')).toBe('2026-11-12');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('bientôt')).toBeNull();
  });

  it('reconnaît les colonnes par leur nom', () => {
    expect(detectColumns(['Date', 'Nom du produit', 'Lien de la vidéo', 'Commission (€)', 'Montant des ventes', 'Quantité', 'Marchand'])).toEqual({
      day: 0,
      product: 1,
      video: 2,
      commission: 3,
      sales: 4,
      quantity: 5,
      merchant: 6,
    });
  });

  it('importe les lignes lisibles et liste les erreurs', () => {
    const r = parseEarningsCsv('date;produit;commission;ventes\n12/11/2026;Friteuse;4,20;139,98\nxx;Gourde;1\n13/11/2026;;1\n14/11/2026;Lampe;?\n');
    expect(r.rows).toEqual([{ line: 2, day: '2026-11-12', product: 'Friteuse', video: null, commission: 4.2, sales: 139.98, quantity: null, merchant: null, kind: 'direct' }]);
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5]);
  });

  it('signale les colonnes obligatoires manquantes', () => {
    expect(parseEarningsCsv('jour;article\n1/1/2026;x').missingColumns).toEqual(['commission']);
  });
});
