import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** Connexion par e-mail et mot de passe : 8 caractères au moins, 72 octets au plus (limite de bcrypt chez Supabase). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export type PasswordProblem = 'passwordRequired' | 'passwordShort' | 'passwordLong' | 'passwordMismatch';

/** Pur : testé. `confirm` vérifié seulement s'il est fourni (inscription, nouveau mot de passe). */
export function checkPassword(password: string, confirm?: string): PasswordProblem | null {
  if (!password) return 'passwordRequired';
  if ([...password].length < PASSWORD_MIN) return 'passwordShort';
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX) return 'passwordLong';
  if (confirm !== undefined && confirm !== password) return 'passwordMismatch';
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mode local uniquement (sans Supabase) : empreinte scrypt gardée dans la base JSON.
// ---------------------------------------------------------------------------------------------------------------------

/** Mot de passe des comptes de démonstration créés par `npm run seed` (mode local seulement). */
export const LOCAL_DEMO_PASSWORD = 'tagtout-local';

export function hashLocalPassword(password: string): string {
  const salt = randomBytes(16).toString('base64url');
  const hash = scryptSync(password, salt, 32).toString('base64url');
  return ['scrypt', salt, hash].join('$');
}

/** Compte sans empreinte (démo créée par le seed) : mot de passe de démonstration. */
export function verifyLocalPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return password === LOCAL_DEMO_PASSWORD;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const given = scryptSync(password, salt, expected.length);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
