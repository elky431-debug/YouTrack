import { isCronAuthorized } from '../../lib/jobs/auth';
import { tick } from '../../lib/jobs/refresh';

/**
 * Fonction d'arrière-plan Netlify (suffixe « -background » : réponse 202 immédiate, puis jusqu'à 15 minutes de travail).
 * Suit les analyses de chaînes, lance le relevé du jour à 5 h (Paris) et enregistre les passages Apify terminés.
 */
export default async (req: Request) => {
  if (!isCronAuthorized(req.headers.get('authorization'))) {
    console.log('[relevé] appel refusé (secret absent ou faux).');
    return;
  }
  const result = await tick();
  console.log(`[relevé] ${JSON.stringify(result)}`);
};
