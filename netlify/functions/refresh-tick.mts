/**
 * Fonction planifiée Netlify, toutes les 15 minutes. Une fonction planifiée n'a que 30 secondes : elle lance la
 * fonction d'arrière-plan `refresh-background` (15 minutes au plus), qui fait le vrai travail (lib/jobs/refresh.ts).
 */
export default async () => {
  const base = process.env.URL ?? process.env.DEPLOY_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.log('[relevé] URL ou CRON_SECRET manquant : rien lancé.');
    return;
  }
  const response = await fetch(`${base}/.netlify/functions/refresh-background`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}` },
  });
  console.log(`[relevé] fonction d'arrière-plan lancée : ${response.status}`);
};

export const config = { schedule: '*/15 * * * *' };
