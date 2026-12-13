import { addDays, parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { DatabaseSize } from '@/lib/db/types';
import { env } from '@/lib/env';

/**
 * Entretien de la base (forfait gratuit de Supabase : 500 Mo). L'historique de vues quotidien (`daily_views`, une ligne
 * par vidéo et par jour) est la seule table qui grossit sans fin : au-delà de 90 jours, ses lignes sont supprimées une
 * fois par jour. Le total des vues de chaque vidéo (`videos.views`) est gardé ; les vues gagnées sur 7 et 30 jours et la
 * courbe d'apparition (90 jours) n'ont pas besoin de plus. Aucun appel payant.
 */
export const LAST_PRUNE_KEY = 'entretien:vues:dernier';
const DONE_KEY = (day: string) => `entretien:vues:${day}`;
const MB = 1024 * 1024;

export interface PruneResult {
  /** Premier jour gardé (AAAA-MM-JJ) ; tout ce qui est avant est supprimé. */
  keepFrom: string;
  deleted: number;
  at: string;
}

export async function pruneDailyViews(repo: Repo, now = new Date()): Promise<PruneResult> {
  const keepFrom = addDays(parisDay(now), -env.dailyViewsRetentionDays);
  const deleted = await repo.deleteDailyViewsBefore(keepFrom);
  const result = { keepFrom, deleted, at: now.toISOString() };
  await repo.setSetting(LAST_PRUNE_KEY, result);
  return result;
}

/** Une fois par jour, au premier passage de la tâche planifiée. */
export async function dailyMaintenance(repo: Repo, now = new Date()): Promise<PruneResult | null> {
  const day = parisDay(now);
  if (await repo.getSetting(DONE_KEY(day))) return null;
  const result = await pruneDailyViews(repo, now);
  // « Anciennes vidéos » : analyses gardées 7 jours (un jour de marge), puis supprimées.
  await repo.deleteVideoAnalysesBefore(new Date(now.getTime() - 8 * 86_400_000).toISOString()).catch((error) => {
    console.warn('[entretien] anciennes vidéos', error instanceof Error ? error.message : error);
  });
  await repo.setSetting(DONE_KEY(day), result);
  return result;
}

export interface DatabaseStatus {
  mb: number;
  limitMb: number;
  alertMb: number;
  /** Part du forfait utilisée, de 0 à 1 (et plus au-delà). */
  ratio: number;
  /** Au-delà du seuil d'alerte (400 Mo par défaut). */
  alert: boolean;
  tables: Array<{ name: string; mb: number }>;
}

/** Pur : testé. */
export function databaseStatus(size: DatabaseSize, alertMb = env.dbSizeAlertMb, limitMb = env.dbSizeLimitMb): DatabaseStatus {
  const mb = size.bytes / MB;
  return {
    mb,
    limitMb,
    alertMb,
    ratio: limitMb > 0 ? mb / limitMb : 0,
    alert: mb > alertMb,
    tables: size.tables.map((t) => ({ name: t.name, mb: t.bytes / MB })),
  };
}
