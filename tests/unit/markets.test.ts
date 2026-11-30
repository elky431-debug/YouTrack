import { describe, expect, it } from 'vitest';
import { apifySpentToday, costSummary, monthlyBudgetLeft, recordApifyCost, recordNexscopeCredits } from '@/lib/costs';
import { LocalRepo } from '@/lib/db/local';
import { pickLocale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n';
import { fr } from '@/lib/i18n/messages/fr';
import { en } from '@/lib/i18n/messages/en';
import { isCandidateChannel, pickKeywords, US_STARTER_KEYWORDS } from '@/lib/jobs/discover';
import { baseKey, marketKey, marketSuffix, toMarket } from '@/lib/markets';
import { getDailyCap, setDailyCap } from '@/lib/nexscope-budget';

describe('marchés', () => {
  it('clés produit : inchangées en France, préfixées aux États-Unis', () => {
    expect(marketKey('asin:B0TEST1234', 'FR')).toBe('asin:B0TEST1234');
    expect(marketKey('asin:B0TEST1234', 'US')).toBe('us:asin:B0TEST1234');
    expect(marketKey('us:asin:B0TEST1234', 'US')).toBe('us:asin:B0TEST1234');
    expect(baseKey('us:asin:B0TEST1234')).toBe('asin:B0TEST1234');
    expect(marketSuffix('FR')).toBe('');
    expect(marketSuffix('US')).toBe(':US');
    expect(toMarket('us')).toBe('US');
    expect(toMarket('de')).toBe('FR');
    expect(toMarket(undefined)).toBe('FR');
  });

  it('langue du navigateur : français, anglais, sinon anglais ; rien = français', () => {
    expect(pickLocale('fr-FR,fr;q=0.9,en;q=0.8')).toBe('fr');
    expect(pickLocale('en-US,en;q=0.9')).toBe('en');
    expect(pickLocale('de-DE,en;q=0.5')).toBe('en');
    expect(pickLocale('es-ES')).toBe('en');
    expect(pickLocale('en;q=0.4,fr;q=0.8')).toBe('fr');
    expect(pickLocale('')).toBe('fr');
    expect(pickLocale(null)).toBe('fr');
  });

  it('dictionnaires : mêmes clés en français et en anglais', () => {
    const keys = (o: unknown, prefix = ''): string[] =>
      o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`])) : [];
    expect(keys(en).sort()).toEqual(keys(fr).sort());
    expect(messages('en').email.digest.subjectOne('Kitchen Lab', 2)).toBe('Kitchen Lab: 2 new videos with products');
  });

  it('coûts séparés par pays, plafond du mois commun', async () => {
    const repo = new LocalRepo(null);
    const now = new Date('2026-11-30T10:00:00Z');
    await recordApifyCost(repo, 0.8, now, 'FR');
    await recordApifyCost(repo, 0.5, now, 'US');
    await recordNexscopeCredits(repo, 100, now, 'US');
    expect(await apifySpentToday(repo, now, 'FR')).toBe(0.8);
    expect(await apifySpentToday(repo, now, 'US')).toBe(0.5);
    const s = await costSummary(repo, now);
    expect(s.byMarket.FR.apifyMonth).toBe(0.8);
    expect(s.byMarket.US.apifyMonth).toBe(0.5);
    expect(s.byMarket.US.nexscopeCreditsMonth).toBe(100);
    expect(s.byMarket.FR.nexscopeCreditsMonth).toBe(0);
    expect(s.apifyMonth).toBeCloseTo(1.3);
    expect(s.totalMonth).toBeCloseTo(s.byMarket.FR.totalMonth + s.byMarket.US.totalMonth);
    // Le plafond de 30 $ compte la France et les États-Unis ensemble.
    await recordApifyCost(repo, 29, now, 'US');
    expect(await monthlyBudgetLeft(repo, now)).toBe(0);
    expect((await costSummary(repo, now)).blocked).toBe(true);
  });

  it('plafond Nexscope réglable par pays', async () => {
    const repo = new LocalRepo(null);
    await setDailyCap(repo, 120, 'US');
    expect(await getDailyCap(repo, 'US')).toBe(120);
    expect(await getDailyCap(repo, 'FR')).toBe(300);
  });

  it('découverte américaine : recherches en anglais de départ, chaînes américaines seulement', () => {
    const picks = pickKeywords({ nicheCounts: new Map(), lastSearched: new Map([['amazon finds', '2026-11-29']]), today: '2026-11-30', max: 4, market: 'US' });
    expect(picks.map((p) => p.keyword)).toEqual(US_STARTER_KEYWORDS.filter((k) => k !== 'amazon finds'));
    expect(isCandidateChannel({ country: 'US', subscribers: 900 }, 'US')).toBe(true);
    expect(isCandidateChannel({ country: 'FR', subscribers: 900 }, 'US')).toBe(false);
  });
});
