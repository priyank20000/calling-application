import { useCall } from '@/context/CallContext.jsx';
import { initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';

export default function ParticipantTile({ peer, stream, giant }) {
  const { name } = useCall();
  const isMe = peer === name;
  return (
    <div
      className={cn(
        'tile-avatar flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.05] py-5 transition-all duration-300',
        stream && 'border-accent-500/50 shadow-[0_0_0_3px_rgba(20,184,166,0.12)]',
        giant && 'border-0 bg-transparent shadow-none'
      )}
    >
      <div className={cn('grid place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent font-bold text-white', giant ? 'h-28 w-28 text-3xl' : 'h-14 w-14 text-base')}>
        {initials(peer)}
      </div>
      <p className="mt-1 text-[13px] font-bold text-white">{isMe ? 'You' : peer}</p>
      <p className="text-[10.5px] text-zinc-400">
        {isMe ? 'Talking' : stream ? 'Connected' : giant ? 'Incoming call…' : 'Connecting…'}
      </p>
      {!isMe && stream && <audio ref={(el) => { if (el) el.srcObject = stream; }} autoPlay playsInline />}
    </div>
  );
}
