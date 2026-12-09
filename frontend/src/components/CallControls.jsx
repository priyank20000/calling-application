import { Mic, MicOff, PhoneOff } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';

export default function CallControls({ children }) {
  const { muted, toggleMute, finishCall } = useCall();
  return (
    <>
      <button className={`control ${muted ? 'selected' : ''}`} onClick={toggleMute}>{muted ? <MicOff/> : <Mic/>}<span>{muted ? 'Unmute' : 'Mute'}</span></button>
      <button className="control reject end" onClick={() => finishCall(true)}><PhoneOff/><span>End call</span></button>
      {children}
    </>
  );
}
