import { Bell, BellOff } from 'lucide-react';
import { toggleCompetitor } from '@/app/app/concurrents/actions';
import { SubmitButton } from '@/components/ui/submit-button';

/** « Surveiller ce concurrent » / « Ne plus surveiller ». */
export function WatchButton({
  channelId,
  watched,
  compact = false,
  labels,
}: {
  channelId: string;
  watched: boolean;
  compact?: boolean;
  labels: { watch: string; watchShort: string; unwatch: string; adding: string; stopping: string };
}) {
  return (
    <form action={toggleCompetitor}>
      <input type="hidden" name="channelId" value={channelId} />
      <input type="hidden" name="watch" value={watched ? '0' : '1'} />
      <SubmitButton pendingLabel={watched ? labels.stopping : labels.adding} className={`${watched || compact ? 'btn-secondary' : 'btn-primary'} ${compact ? 'btn-sm' : ''}`}>
        {watched ? <BellOff className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
        {watched ? labels.unwatch : compact ? labels.watchShort : labels.watch}
      </SubmitButton>
    </form>
  );
}
