import { useCall } from '@/context/CallContext.jsx';
import { initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';

export default function ParticipantTile({ peer, stream, giant, compact = false, speaking = false }) {
  const { name } = useCall();
  const isMe = peer === name;
  const hasVideo = !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live');
  return (
    <div
      className={cn(
        compact
          ? 'w-[104px] rounded-xl border border-white/20 bg-black/75 px-2 py-2 shadow-lg backdrop-blur-md'
          : 'tile-avatar flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.05] py-5',
        !compact && (stream || hasVideo) && 'border-accent-500/50 shadow-[0_0_0_3px_rgba(20,184,166,0.12)]',
        speaking && 'speaker-card-active animate-[speaker-card-pulse_1.1s_ease-in-out_infinite]',
        !compact && (giant || hasVideo) && 'border-0 bg-transparent shadow-none',
        'transition-all duration-300'
      )}
    >
      <div className={cn(
        'relative grid place-items-center overflow-hidden',
        compact && hasVideo ? 'h-14 w-full rounded-lg bg-black' : compact ? 'h-9 w-9 rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-xs' : 'rounded-[var(--radius-md)]',
        !compact && hasVideo && 'h-[150px] w-full bg-black',
        !compact && !giant && !hasVideo && 'rounded-full bg-gradient-to-br from-accent-400 to-sky-accent',
        !compact && !hasVideo && (giant ? 'h-28 w-28 text-3xl' : 'h-14 w-14 text-base'),
        !hasVideo && 'font-bold text-white',
        speaking && !hasVideo && 'speaker-avatar-active animate-[speaker-avatar-pulse_1s_ease-in-out_infinite]'
      )}>
        {hasVideo ? (
          <video autoPlay playsInline className="h-full w-full object-cover" ref={(el) => { if (el && el.srcObject !== stream) el.srcObject = stream; }} />
        ) : (
          initials(peer)
        )}
      </div>
      <p className="mt-1 text-[13px] font-bold text-white">{isMe ? 'You' : peer}</p>
      <p className="text-[10.5px] text-zinc-400">
        {isMe ? 'Talking' : stream ? 'Connected' : giant ? 'Incoming call…' : 'Connecting…'}
      </p>
      {!isMe && stream && !hasVideo && <audio ref={(el) => { if (el) el.srcObject = stream; }} autoPlay playsInline />}
    </div>
  );
}
