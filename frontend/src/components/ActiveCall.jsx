import { useState } from 'react';
import { MessageSquare, UserPlus, Volume2, AudioWaveform, PhoneOff, X, Smartphone, Monitor, Tablet } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';
import { VOICES } from '../services/audioProcessor.js';
import { initials, formatTime } from '../utils/format.js';
import { deviceLabel } from '../services/socket.js';
import IncomingCall from './IncomingCall.jsx';
import CallControls from './CallControls.jsx';
import ChatPanel from './ChatPanel.jsx';
import ParticipantTile from './ParticipantTile.jsx';

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

export default function ActiveCall({ users }) {
  const {
    call, seconds, voice, setVoice, volume, setVolume, finishCall,
    remoteStreams, inviteToCall, device, typingUsers
  } = useCall();
  const [chatOpen, setChatOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  if (!call) return null;

  const phaseLabel = call.phase === 'incoming' ? 'INCOMING VOICE CALL'
    : call.participants.length > 2 ? `GROUP VOICE CALL · ${call.participants.length} PEOPLE`
    : 'VOICE CALL';
  const statusLabel = call.phase === 'active' ? formatTime(seconds)
    : call.phase === 'incoming' ? 'Incoming call…'
    : call.phase === 'ringing' ? 'Ringing…' : 'Connecting…';
  const MyDeviceIcon = DEVICE_ICONS[device] || Monitor;
  const canInvite = call.phase !== 'incoming' && call.participants.length < 5;

  return (
    <div className={`call-stage wide ${call.phase === 'incoming' ? 'ringing' : ''}`}>
      <div className="call-top-label"><span className="pulse-dot" />{phaseLabel}</div>

      {call.phase === 'incoming' ? (
        <>
          <div className="avatar giant">{initials(call.inviter || call.participants[1])}</div>
          <h1>{call.inviter || call.participants[1]}</h1>
          <p className="call-status">{call.participants.length > 2 ? 'Group call invitation' : statusLabel}</p>
        </>
      ) : (
        <div className={`tile-grid count-${call.participants.length}`}>
          {call.participants.map(p => (
            <ParticipantTile key={p} peer={p} stream={remoteStreams[p]} />
          ))}
        </div>
      )}
      <p className="call-status">{statusLabel}</p>
      {chatOpen && typingUsers.length > 0 && (
        <p className="typing-banner"><span className="typing-dots"><i /><i /><i /></span>{typingUsers.length === 1 ? `${typingUsers[0]} is typing…` : `${typingUsers.join(', ')} are typing…`}</p>
      )}

      <div className="call-controls">
        {call.phase === 'incoming' ? <IncomingCall />
          : call.phase === 'active' ? (
            <>
              <CallControls>
                <button className={`control wide-btn ${chatOpen ? 'selected' : ''}`} onClick={() => setChatOpen(o => !o)} title="Live chat">
                  <MessageSquare /><span>Chat</span>
                </button>
                <button className={`control wide-btn ${inviteOpen ? 'selected' : ''}`} onClick={() => setInviteOpen(o => !o)} disabled={!canInvite} title="Invite to call">
                  <UserPlus /><span>Invite</span>
                </button>
                <div className="voice-picker" title="Voice changer">
                  <AudioWaveform size={16} />
                  <div className="voice-chips">
                    {VOICES.map(v => (
                      <button key={v.id} className={`voice-chip ${voice === v.id ? 'on' : ''}`} onClick={() => setVoice(v.id)}>{v.label}</button>
                    ))}
                  </div>
                </div>
                <div className="volume-control" title={`Volume ${volume}%`}>
                  <Volume2 size={16} />
                  <input type="range" min={0} max={200} step={5} value={volume}
                    onChange={e => setVolume(Number(e.target.value))}
                    style={{ '--fill': `${(volume / 200) * 100}%` }} aria-label="Call volume" />
                  <span>{volume}%</span>
                </div>
              </CallControls>
            </>
          )
          : <button className="control reject end" onClick={() => finishCall(true, 'Call cancelled')}><PhoneOff /><span>Cancel</span></button>}
      </div>

      <div className="device-chip"><MyDeviceIcon size={13} /> {deviceLabel(device)}</div>

      {inviteOpen && canInvite && (
        <InviteList users={users} participants={call.participants} onInvite={inviteToCall} onDone={() => setInviteOpen(false)} />
      )}

      {chatOpen && <ChatPanel onClose={() => setChatOpen(false)} />}
    </div>
  );
}

function InviteList({ users, participants, onInvite, onDone }) {
  const candidates = users.filter(u => !participants.includes(u.name));
  return (
    <div className="invite-list">
      <div className="chat-head"><h4>Invite to call</h4><button onClick={onDone} aria-label="Close"><X size={17} /></button></div>
      {candidates.length === 0 && <p className="chat-empty">No one else is available to invite.</p>}
      {candidates.map(u => {
        const Icon = DEVICE_ICONS[u.device] || Monitor;
        return (
          <button key={u.name} className="invite-row" onClick={() => { onInvite(u.name); onDone(); }}>
            <span className="avatar tiny">{initials(u.name)}</span>
            <span className="invite-name">{u.name}</span>
            <span className="device-tag"><Icon size={12} /> {deviceLabel(u.device)}</span>
          </button>
        );
      })}
    </div>
  );
}
