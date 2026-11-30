'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Suit l'analyse en cours (toutes les 4 secondes) et recharge la page quand elle est terminée. */
export function ScanPoller({ channelId }: { channelId: string }) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/espion/${encodeURIComponent(channelId)}`, { cache: 'no-store' });
        const data = (await res.json()) as { status?: string; id?: string };
        if (stopped) return;
        if (data.status && data.status !== 'en_cours') {
          clearInterval(timer);
          if (data.id && data.id !== channelId) router.replace(`/app/espion/${encodeURIComponent(data.id)}`);
          else router.refresh();
        }
      } catch {
        // réseau : on réessaie au prochain tour
      }
    }, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [channelId, router]);
  return null;
}
