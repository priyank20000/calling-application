import { Volume2, AudioWaveform, PhoneOff } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';
import { VOICES } from '../services/audioProcessor.js';
import { initials, formatTime } from '../utils/format.js';
import IncomingCall from './IncomingCall.jsx';
import CallControls from './CallControls.jsx';

export default function ActiveCall() {
  const { call, seconds, voice, setVoice, volume, setVolume, finishCall } = useCall();
  if (!call) return null;

  const phaseLabel = call.phase === 'active' ? 'VOICE CALL'
    : call.phase === 'incoming' ? 'INCOMING VOICE CALL' : 'VOICE CALL';
  const statusLabel = call.phase === 'active' ? formatTime(seconds)
    : call.phase === 'incoming' ? 'Incoming call…'
    : call.phase === 'ringing' ? 'Ringing…' : 'Connecting…';

  return (
    <div className="call-stage">
      <div className="call-top-label"><span className="pulse-dot"/>{phaseLabel}</div>
      <div className="avatar giant">{initials(call.peer)}</div>
      <h1>{call.peer}</h1>
      <p className="call-status">{statusLabel}</p>
      <div className="call-controls">
        {call.phase === 'incoming' ? <IncomingCall/>
          : call.phase === 'active' ? <CallControls>
              <div className="voice-picker" title="Voice changer">
                <AudioWaveform size={16}/>
                <div className="voice-chips">
                  {VOICES.map(v => <button key={v.id} className={`voice-chip ${voice === v.id ? 'on' : ''}`} onClick={() => setVoice(v.id)}>{v.label}</button>)}
                </div>
              </div>
              <div className="volume-control" title={`Volume ${volume}%`}>
                <Volume2 size={16}/>
                <input type="range" min={0} max={200} step={5} value={volume}
                  onChange={e => setVolume(Number(e.target.value))}
                  style={{'--fill': `${(volume / 200) * 100}%`}} aria-label="Call volume"/>
                <span>{volume}%</span>
              </div>
            </CallControls>
          : <button className="control reject end" onClick={() => finishCall(true, 'Call cancelled')}><PhoneOff/><span>Cancel</span></button>}
      </div>
    </div>
  );
}
