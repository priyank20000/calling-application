import { PhoneCall, PhoneMissed, Video } from 'lucide-react';
import { cn } from '@/lib/utils';

function clock(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function durationLabel(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
}

export default function CallEventBubble({ event, onCallAgain, disabled, isOutgoing }) {
  const missed = event.status === 'missed';
  const declined = event.status === 'rejected';
  const isVideo = event.callType === 'video';
  const Icon = missed || declined ? PhoneMissed : isVideo ? Video : PhoneCall;
  const title = missed ? 'Missed call' : declined ? 'Declined call' : isVideo ? 'Video call' : 'Audio call';
  const start = event.startedAt || event.createdAt || event.endedAt;
  const end = event.endedAt || event.createdAt || event.startedAt;

  return (
    <div className={cn('flex py-2', isOutgoing ? 'justify-end' : 'justify-start')}>
      <div className="w-[min(320px,92%)] overflow-hidden rounded-[18px] border border-line bg-surface-1 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <span className={cn(
            'grid h-10 w-10 shrink-0 place-items-center rounded-full',
            missed || declined ? 'bg-danger-dim text-danger' : 'bg-accent-500/15 text-accent-600 dark:text-accent-300'
          )}>
            <Icon size={19} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-ink-0">{title}</p>
            <p className="mt-1 text-[11.5px] text-ink-2">
              {clock(start)} – {clock(end)} · {durationLabel(event.durationSeconds)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCallAgain}
          disabled={disabled}
          className="w-full border-t border-line bg-surface-2/60 px-4 py-2.5 text-[12.5px] font-semibold text-accent-600 transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45 dark:text-accent-300"
        >
          Call again
        </button>
      </div>
    </div>
  );
}
