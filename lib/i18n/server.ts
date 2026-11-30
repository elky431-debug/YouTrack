import { getRequestLocale, getViewer } from '@/lib/auth/session';
import { i18n } from './index';

/** Langue de la page en cours : celle de l'abonné connecté, sinon cookie du sélecteur, sinon navigateur. */
export async function getI18n() {
  const viewer = await getViewer().catch(() => null);
  return i18n(viewer?.locale ?? getRequestLocale());
}
