import { NextResponse } from 'next/server';
import { subscribedApiViewer } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { pollChannelScan } from '@/lib/jobs/spy';

export const dynamic = 'force-dynamic';

/** État de l'analyse d'une chaîne (suivie par la page de résultats). */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { response } = await subscribedApiViewer();
  if (response) return response;
  const repo = getRepo();
  const id = decodeURIComponent(params.id);
  const before = await repo.getChannel(id);
  if (!before) return NextResponse.json({ status: 'introuvable' }, { status: 404 });
  const channel = await pollChannelScan(repo, id);
  // Chaîne renommée (identifiant UC… découvert pendant l'analyse) : la page suit le nouvel identifiant.
  if (!channel) {
    const renamed = before.handle ? await repo.findChannelByHandle(before.handle) : null;
    return NextResponse.json({ status: renamed?.last_run_status ?? 'termine', id: renamed?.id ?? id });
  }
  return NextResponse.json({ status: channel.last_run_status ?? 'termine', id: channel.id });
}
