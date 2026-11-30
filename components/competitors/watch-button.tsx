import { Bell, BellOff } from 'lucide-react';
import { toggleCompetitor } from '@/app/app/concurrents/actions';
import { SubmitButton } from '@/components/ui/submit-button';

/** « Surveiller ce concurrent » / « Ne plus surveiller ». */
export function WatchButton({ channelId, watched, compact = false }: { channelId: string; watched: boolean; compact?: boolean }) {
  return (
    <form action={toggleCompetitor}>
      <input type="hidden" name="channelId" value={channelId} />
      <input type="hidden" name="watch" value={watched ? '0' : '1'} />
      <SubmitButton
        pendingLabel={watched ? 'Arrêt…' : 'Ajout…'}
        className={`${watched ? 'btn-secondary' : compact ? 'btn-secondary' : 'btn-primary'} ${compact ? 'btn-sm' : ''}`}
      >
        {watched ? <BellOff className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
        {watched ? 'Ne plus surveiller' : compact ? 'Surveiller' : 'Surveiller ce concurrent'}
      </SubmitButton>
    </form>
  );
}
