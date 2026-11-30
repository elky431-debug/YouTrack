import { BRAND_SLUG } from '@/lib/brand';

/** Cookie de session du mode local (signé HMAC). */
export const LOCAL_SESSION_COOKIE = `${BRAND_SLUG}_session`;
/** Page demandée avant un lien reçu par e-mail (réinitialisation du mot de passe). */
export const NEXT_PATH_COOKIE = `${BRAND_SLUG}_suite`;

export const PROTECTED_PREFIXES = ['/app', '/admin', '/abonnement'];
