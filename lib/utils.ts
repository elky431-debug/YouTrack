import { randomBytes, randomUUID } from 'node:crypto';

export function randomId(): string {
  return randomUUID();
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

export { cx } from './cx';
