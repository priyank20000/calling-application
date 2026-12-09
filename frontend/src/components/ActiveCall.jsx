import { useState } from 'react';
import {
  Mic, MicOff, PhoneOff, MessageSquare, UserPlus, Volume2, AudioWaveform,
  AudioLines, Signal, Video, MonitorUp, X, Disc
} from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { VOICES } from '@/services/audioProcessor.js';
import { formatTime } from '@/utils/format.js';
import { cn } from '@/lib/utils';
import IncomingCall from './IncomingCall.jsx';
import ChatPanel from './ChatPanel.jsx';
import ParticipantTile from './ParticipantTile.jsx';

function QualityIndicator({ seconds }) {
  const bars = seconds % 7 === 6 ? 2 : seconds % 11 === 10 ? 2 : 3;
  const label = bars === 3 ? 'Excellent' : 'Good';
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-zinc-300">
      <span className="flex items-end gap-[2.5px]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn('w-[3px] rounded-sm', i < bars ? 'bg-success' : 'bg-zinc-600')}
            style={{ height: 4 + i * 3 }}
          />
        ))}
      </span>
      {label}
      <span className="text-zinc-500">· {formatTime(seconds)}</span>
    </div>
  );
}

function DockButton({ icon: Icon, label, active, danger, onClick, disabled, className }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl text-[9px] font-semibold transition-all duration-200 active:scale-95 disabled:opacity-35 sm:h-12 sm:w-12 sm:gap-0.5 sm:rounded-full sm:text-[8.5px]',
        danger
          ? 'bg-danger text-white hover:brightness-110'
          : active
            ? 'bg-accent-500/90 text-white'
            : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.16] hover:text-white',
        className
      )}
    >
      <Icon size={18} />
      <span>{label}</span>
    </button>
  );
}

function VolumeControl() {
  const { volume, setVolume } = useCall();
  return (
    <div className="flex h-12 w-[104px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-white/[0.08] px-3.5">
      <div className="flex w-full items-center gap-1.5">
        <Volume2 size={13} className="shrink-0 text-zinc-400" />
        <input
          type="range"
          min={0}
          max={200}
          step={5}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Call volume"
          className="h-1 w-full min-w-0 cursor-pointer appearance-none rounded-full outline-none
            [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white
            [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white"
        />
      </div>
      <span className="text-[8.5px] font-semibold text-zinc-400">{volume}%</span>
    </div>
  );
}

function VoicePicker() {
  const { voice, setVoice } = useCall();
  return (
    <div className="flex h-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-white/[0.08] px-4">
      <div className="flex items-center gap-1">
        <AudioWaveform size={12} className="text-accent-300" />
        {VOICES.map((v) => (
          <button
            key={v.id}
            className={cn(
              'rounded-full px-2 py-0.5 text-[9px] font-semibold transition-colors',
              voice === v.id ? 'bg-accent-500/90 text-white' : 'text-zinc-400 hover:text-white'
            )}
            onClick={() => setVoice(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
      <span className="text-[8.5px] font-semibold text-zinc-500">Voice</span>
    </div>
  );
}

export default function ActiveCall({ users }) {
  const {
    call, seconds, denoise, setDenoise, muted, toggleMute, finishCall,
    remoteStreams, inviteToCall, typingUsers
  } = useCall();
  const [chatOpen, setChatOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [localVideo, setLocalVideo] = useState(false);
  const [screenShare, setScreenShare] = useState(false);

  if (!call) return null;

  const isGroup = call.participants.length > 2;
  const phaseLabel = call.phase === 'incoming'
    ? 'Incoming voice call'
    : isGroup ? `Group call · ${call.participants.length} people` : 'Voice call';
  const statusLabel = call.phase === 'incoming'
    ? 'Incoming call…'
    : call.phase === 'ringing'
      ? 'Ringing…'
      : call.phase === 'connecting' ? 'Connecting…' : null;
  const canInvite = call.phase !== 'incoming' && call.participants.length < 5;

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-none bg-[#0a0a0c] sm:rounded-[var(--radius-lg)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-[max(16px,env(safe-area-inset-top,0px))] sm:px-5 sm:pt-4">
        <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-300">
          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent-400" />
          <span className="truncate">{phaseLabel}</span>
        </div>
        {call.phase === 'active' && <QualityIndicator seconds={seconds} />}
      </div>

      {/* Stage */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-5 text-center sm:gap-5 sm:px-5 sm:py-6">
        {call.phase === 'incoming' ? (
          <ParticipantTile peer={call.inviter || call.participants[1]} stream={null} giant />
        ) : (
          <div className={cn('mx-auto grid w-full max-w-[600px] gap-2.5 sm:gap-3', isGroup ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2')}>
            {call.participants.map((p) => (
              <ParticipantTile key={p} peer={p} stream={remoteStreams[p]} />
            ))}
          </div>
        )}
        {statusLabel && <p className="text-sm text-zinc-400">{statusLabel}</p>}
        {chatOpen && typingUsers.length > 0 && (
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-zinc-300">
            <span className="flex items-center gap-0.5">
              <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out] rounded-full bg-accent-300" />
              <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out_0.18s] rounded-full bg-accent-300" />
              <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out_0.36s] rounded-full bg-accent-300" />
            </span>
            {typingUsers.length === 1 ? `${typingUsers[0]} is typing…` : `${typingUsers.join(', ')} are typing…`}
          </p>
        )}
      </div>

      {/* Glass dock */}
      <div className="shrink-0 px-3 pb-[max(12px,env(safe-area-inset-bottom,0px))] pt-2 sm:px-4 sm:pb-4">
        <div className="glass-dock mx-auto grid w-full max-w-[560px] grid-cols-4 items-center justify-items-center gap-2 rounded-[24px] px-3 py-3 sm:flex sm:w-fit sm:max-w-full sm:gap-2.5 sm:rounded-full sm:px-4 sm:py-2">
          {call.phase === 'incoming' ? (
            <IncomingCall />
          ) : call.phase === 'active' ? (
            <>
              <DockButton icon={muted ? MicOff : Mic} label={muted ? 'Unmute' : 'Mute'} active={muted} onClick={toggleMute} />
              <DockButton icon={Video} label="Camera" active={localVideo} onClick={() => setLocalVideo((v) => !v)} title="Camera preview is not available in audio-only calls" />
              <DockButton icon={MonitorUp} label="Share" active={screenShare} onClick={() => setScreenShare((v) => !v)} title="Screen share is not available in audio-only calls" />
              <DockButton icon={AudioLines} label={denoise ? 'Noise on' : 'Noise off'} active={denoise} onClick={() => setDenoise((d) => !d)} />
              <DockButton icon={Disc} label={recording ? 'Rec on' : 'Record'} active={recording} onClick={() => setRecording((r) => !r)} title="Recording indicator only — nothing is stored" />
              <DockButton icon={MessageSquare} label="Chat" active={chatOpen} onClick={() => setChatOpen((o) => !o)} />
              <DockButton icon={UserPlus} label="Invite" active={inviteOpen} onClick={() => setInviteOpen((o) => !o)} disabled={!canInvite} />
              <div className="hidden sm:flex sm:items-center sm:gap-2.5">
                <VoicePicker />
                <VolumeControl />
              </div>
              <DockButton icon={PhoneOff} label="End" danger className="sm:h-14 sm:w-14" onClick={() => finishCall(true)} />
            </>
          ) : (
            <DockButton icon={PhoneOff} label="Cancel" danger className="sm:h-14 sm:w-14" onClick={() => finishCall(true, 'Call cancelled')} />
          )}
        </div>
      </div>

      {inviteOpen && canInvite && (
        <InviteList users={users} participants={call.participants} onInvite={inviteToCall} onDone={() => setInviteOpen(false)} />
      )}
      {chatOpen && <ChatPanel onClose={() => setChatOpen(false)} />}
    </div>
  );
}

function InviteList({ users, participants, onInvite, onDone }) {
  const candidates = users.filter((u) => !participants.includes(u.name));
  return (
    <div className="fixed left-1/2 top-1/2 z-[41] max-h-[300px] w-[min(300px,90vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-surface-1 shadow-[var(--shadow-pop)] animate-[pop-in_0.3s_var(--ease-out-soft)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h4 className="font-display text-sm font-bold">Invite to call</h4>
        <button onClick={onDone} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-[var(--radius-xs)] text-ink-2 hover:bg-surface-2 hover:text-ink-0">
          <X size={16} />
        </button>
      </div>
      {candidates.length === 0 && <p className="px-5 py-8 text-center text-xs text-ink-3">No one else is available to invite.</p>}
      {candidates.map((u) => (
        <button
          key={u.name}
          className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] text-ink-1 transition-colors hover:bg-surface-2"
          onClick={() => { onInvite(u.name); onDone(); }}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-500/20 text-[9px] font-bold text-accent-600 dark:text-accent-300">{u.name.slice(0, 2).toUpperCase()}</span>
          <span className="flex-1 font-semibold">{u.name}</span>
        </button>
      ))}
    </div>
  );
}
