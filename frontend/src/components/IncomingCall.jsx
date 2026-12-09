import { Phone, PhoneOff } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';

export default function IncomingCall() {
  const { acceptCall, finishCall } = useCall();
  return (
    <>
      <button
        className="flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-full border border-white/25 bg-white/10 text-[9.5px] font-semibold text-white transition-all hover:bg-danger hover:border-danger active:scale-95"
        onClick={() => finishCall(true, 'Call declined')}
      >
        <PhoneOff size={18} /><span>Decline</span>
      </button>
      <button
        className="flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-full border border-success bg-success text-[9.5px] font-semibold text-white transition-all hover:brightness-110 active:scale-95 animate-[accept-pulse_1.5s_ease-in-out_infinite]"
        onClick={acceptCall}
      >
        <Phone size={18} /><span>Accept</span>
      </button>
    </>
  );
}
