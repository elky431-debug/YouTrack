import { describe, expect, it } from 'vitest';
import { checkPassword, hashLocalPassword, LOCAL_DEMO_PASSWORD, verifyLocalPassword } from '@/lib/auth/password';
import { LocalRepo } from '@/lib/db/local';
import { en } from '@/lib/i18n/messages/en';
import { fr } from '@/lib/i18n/messages/fr';

describe('mot de passe', () => {
  it('8 caractères minimum, confirmation identique, 72 octets au plus', () => {
    expect(checkPassword('')).toBe('passwordRequired');
    expect(checkPassword('court12')).toBe('passwordShort');
    expect(checkPassword('assez-long')).toBeNull();
    expect(checkPassword('assez-long', 'assez-long')).toBeNull();
    expect(checkPassword('assez-long', 'autre-chose')).toBe('passwordMismatch');
    expect(checkPassword('é'.repeat(37))).toBe('passwordLong');
    // Chaque problème a son message, en français et en anglais.
    for (const key of ['passwordRequired', 'passwordShort', 'passwordLong', 'passwordMismatch'] as const) {
      expect(fr.auth.errors[key]).toBeTruthy();
      expect(en.auth.errors[key]).toBeTruthy();
    }
  });

  it('empreinte locale : jamais le mot de passe en clair, vérification exacte', () => {
    const stored = hashLocalPassword('mon-mot-de-passe');
    expect(stored).not.toContain('mon-mot-de-passe');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(verifyLocalPassword('mon-mot-de-passe', stored)).toBe(true);
    expect(verifyLocalPassword('mauvais-mot-de-passe', stored)).toBe(false);
    // Comptes de démo du seed (sans empreinte) : mot de passe de démonstration seulement.
    expect(verifyLocalPassword(LOCAL_DEMO_PASSWORD, undefined)).toBe(true);
    expect(verifyLocalPassword('autre', undefined)).toBe(false);
  });
});

describe('comptes du mode local', () => {
  it('inscription active tout de suite, connexion, doublon refusé, nouveau mot de passe', async () => {
    const repo = new LocalRepo(null);
    const created = await repo.localSignUp('Prenom@Gmail.com', 'premier-mdp');
    expect(created).toMatchObject({ ok: true, user: { email: 'prenom@gmail.com' } });
    expect(await repo.localSignUp('prenom@gmail.com', 'autre-mdp-123')).toEqual({ ok: false, reason: 'exists' });
    const login = await repo.localSignIn('prenom@gmail.com', 'premier-mdp');
    expect(login.ok).toBe(true);
    expect(await repo.localSignIn('prenom@gmail.com', 'mauvais-mdp')).toEqual({ ok: false, reason: 'invalidCredentials' });
    expect(await repo.localSignIn('inconnu@gmail.com', 'premier-mdp')).toEqual({ ok: false, reason: 'invalidCredentials' });
    if (!login.ok) return;
    expect(await repo.localSetPassword(login.user.id, 'nouveau-mdp')).toBe(true);
    expect((await repo.localSignIn('prenom@gmail.com', 'premier-mdp')).ok).toBe(false);
    expect((await repo.localSignIn('prenom@gmail.com', 'nouveau-mdp')).ok).toBe(true);
    // Le mot de passe n'est jamais gardé en clair dans la base.
    expect(JSON.stringify(repo.dump())).not.toContain('nouveau-mdp');
  });
});
