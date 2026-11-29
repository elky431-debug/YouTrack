import { NextResponse } from 'next/server';
import { isCronAuthorized } from '@/lib/jobs/auth';
import { tick } from '@/lib/jobs/refresh';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Passage de la tâche planifiée, pour un planificateur externe (cron Vercel, GitHub Actions…). Sur Netlify, la fonction
 * planifiée `refresh-tick` appelle directement la fonction d'arrière-plan. `?force=1` relance le relevé du jour.
 */
async function handle(request: Request) {
  if (!isCronAuthorized(request.headers.get('authorization'))) return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  const force = new URL(request.url).searchParams.get('force') === '1';
  try {
    return NextResponse.json({ ok: true, ...(await tick({ force })) });
  } catch (error) {
    console.error('[cron]', error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: 'Passage impossible pour le moment.' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
