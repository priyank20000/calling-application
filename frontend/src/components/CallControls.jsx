import { Mic, MicOff, PhoneOff, AudioLines } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';

export default function CallControls({ children }) {
  const { muted, toggleMute, denoise, setDenoise, finishCall } = useCall();
  return (
    <>
      <button className={`control ${muted ? 'selected' : ''}`} onClick={toggleMute}>{muted ? <MicOff /> : <Mic />}<span>{muted ? 'Unmute' : 'Mute'}</span></button>
      <button className="control reject end" onClick={() => finishCall(true)}><PhoneOff /><span>End call</span></button>
      <button
        className={`control wide-btn ${denoise ? 'selected' : ''}`}
        onClick={() => setDenoise(d => !d)}
        title={denoise ? 'Noise cancellation is on' : 'Noise cancellation is off'}
      >
        <AudioLines /><span>{denoise ? 'Noise on' : 'Noise off'}</span>
      </button>
      {children}
    </>
  );
}
