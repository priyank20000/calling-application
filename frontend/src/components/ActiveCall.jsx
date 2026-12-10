import { useEffect, useRef, useState } from 'react';
import {
  Mic, MicOff, Phone, PhoneOff, MessageSquare, UserPlus, Volume2, AudioWaveform,
  AudioLines, Signal, Video, MonitorUp, Maximize2, Minimize2, X, Disc, Square
} from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { VOICES } from '@/services/audioProcessor.js';
import { formatTime, initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';
import IncomingCall from './IncomingCall.jsx';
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
  const pct = (Math.min(volume, 200) / 200) * 100;
  return (
    <div className="flex h-12 w-[104px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-white/[0.08] px-3.5">
      <div className="flex w-full items-center gap-1.5">
        <Volume2 size={13} className="shrink-0 text-zinc-400" />
        <div className="relative flex min-w-0 flex-1 items-center">
          <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-zinc-600">
            <div className="h-full rounded-full bg-accent-400" style={{ width: `${pct}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Call volume"
            className="h-1 w-full cursor-pointer appearance-none rounded-full bg-transparent outline-none
              [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-300 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow
              [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-zinc-300 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow
              [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-transparent"
          />
        </div>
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

export default function ActiveCall({ users, onMinimize }) {
  const {
    call, seconds, denoise, setDenoise, muted, toggleMute, finishCall,
    remoteStreams, remoteScreenStreams, activeSpeakers, inviteToCall,
    cameraStream, screenStream, recording, recordingSeconds,
    toggleCamera, toggleScreenShare, toggleRecording
  } = useCall();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [screenFullscreen, setScreenFullscreen] = useState(false);
  const screenShareRef = useRef(null);
  const remoteScreenEntries = call ? Object.entries(remoteScreenStreams) : [];
  const sharedScreen = screenStream || remoteScreenEntries[0]?.[1] || null;
  const sharedScreenOwner = screenStream ? null : remoteScreenEntries[0]?.[0];

  useEffect(() => {
    const syncFullscreen = () => setScreenFullscreen(document.fullscreenElement === screenShareRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  async function toggleScreenFullscreen() {
    if (!screenShareRef.current) return;
    try {
      if (document.fullscreenElement === screenShareRef.current) await document.exitFullscreen();
      else await screenShareRef.current.requestFullscreen();
    } catch {
      setScreenFullscreen(false);
    }
  }

  if (!call) return null;

  const isGroup = call.participants.length > 2;
  const caller = call.inviter || call.participants[1];
  const phaseLabel = call.phase === 'incoming'
    ? `${caller} is calling`
    : isGroup ? `Group call · ${call.participants.length} people` : 'Voice call';
  const statusLabel = call.phase === 'incoming'
    ? 'Incoming call…'
    : call.phase === 'ringing'
      ? 'Ringing…'
      : call.phase === 'connecting' ? 'Connecting…' : null;
  const canInvite = call.phase !== 'incoming' && call.participants.length < 5;

  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-hidden bg-[#0a0a0c]',
        call.phase === 'incoming'
          ? 'fixed inset-0 z-50 min-h-dvh rounded-none'
          : 'relative rounded-none sm:rounded-[var(--radius-lg)]'
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-[max(16px,env(safe-area-inset-top,0px))] sm:px-5 sm:pt-4">
        <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-300">
          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent-400" />
          <span className="truncate">{phaseLabel}</span>
        </div>
        {call.phase === 'active' && <QualityIndicator seconds={seconds} />}
      </div>

      {/* Stage */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-4 overflow-x-hidden overflow-y-auto px-4 py-5 text-center sm:gap-5 sm:px-5 sm:py-6">
        {call.phase === 'incoming' ? (
          <div className="flex flex-col items-center gap-4 animate-[fade-up_0.4s_var(--ease-out-soft)]">
            <div className="relative grid place-items-center">
              <span className="absolute h-32 w-32 rounded-full bg-accent-500/25 animate-[accept-pulse_1.5s_ease-in-out_infinite] sm:h-40 sm:w-40" />
              <span className="absolute h-32 w-32 rounded-full bg-accent-500/15 animate-[accept-pulse_1.5s_ease-in-out_0.4s_infinite] sm:h-40 sm:w-40" />
              <span className="grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-4xl font-bold text-white shadow-[0_16px_40px_rgba(13,148,136,0.35)] sm:h-36 sm:w-36">
                {initials(caller)}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <p className="font-display text-[26px] font-extrabold tracking-tight text-white sm:text-3xl">{caller}</p>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-1.5 text-[12px] font-semibold text-zinc-300">
                <Phone size={13} className="text-accent-300" /> wants to talk to you
              </p>
            </div>
          </div>
        ) : (
          <div className={cn('mx-auto grid w-full max-w-[600px] gap-2.5 sm:gap-3', isGroup ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2')}>
            {call.participants.map((p) => (
              <ParticipantTile key={p} peer={p} stream={remoteStreams[p]} speaking={activeSpeakers.includes(p)} />
            ))}
          </div>
        )}
        {cameraStream && (
          <video
            autoPlay playsInline muted
            className="mx-auto mt-1 h-[180px] w-[min(320px,90%)] rounded-[var(--radius-md)] border border-accent-500/40 bg-black object-cover shadow-[var(--shadow-card)]"
            ref={(el) => { if (el && el.srcObject !== cameraStream) el.srcObject = cameraStream; }}
          />
        )}
        {sharedScreen && (
          <ScreenSharePanel
            stream={sharedScreen}
            owner={sharedScreenOwner}
            participants={call.participants}
            remoteStreams={remoteStreams}
            activeSpeakers={activeSpeakers}
            fullscreen={screenFullscreen}
            containerRef={screenShareRef}
            onToggleFullscreen={toggleScreenFullscreen}
          />
        )}
        {statusLabel && <p className="text-sm text-zinc-400">{statusLabel}</p>}
      </div>

      {/* Glass dock */}
      <div
        className={cn(
          'shrink-0 px-3 pt-2 sm:px-4',
          call.phase === 'incoming'
            ? 'pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] xl:pb-4'
        )}
      >
        <div
          className={cn(
            'glass-dock mx-auto w-full items-center justify-center',
            call.phase === 'incoming'
              ? 'flex max-w-[320px] gap-6 rounded-[24px] px-5 py-4'
              : 'grid max-w-[920px] grid-cols-4 justify-items-center gap-2 rounded-[24px] px-3 py-3 sm:flex sm:max-w-full sm:flex-wrap sm:gap-2.5 sm:rounded-full sm:px-4 sm:py-2'
          )}
        >
          {call.phase === 'incoming' ? (
            <IncomingCall />
          ) : call.phase === 'active' ? (
            <>
              <DockButton icon={muted ? MicOff : Mic} label={muted ? 'Unmute' : 'Mute'} active={muted} onClick={toggleMute} />
              <DockButton icon={Video} label="Camera" active={!!cameraStream} onClick={toggleCamera} title="Share your camera video" />
              <DockButton icon={MonitorUp} label="Share" active={!!screenStream} onClick={toggleScreenShare} title="Share your screen with everyone on the call" />
              <DockButton icon={AudioLines} label={denoise ? 'Noise on' : 'Noise off'} active={denoise} onClick={() => setDenoise((d) => !d)} />
              <DockButton icon={recording ? Square : Disc} label={recording ? `Stop ${formatTime(recordingSeconds)}` : 'Record'} active={recording} onClick={toggleRecording} title={recording ? 'Stop and save the recording' : 'Record the call audio (and screen if shared)'} />
              <DockButton icon={MessageSquare} label="Chat" onClick={onMinimize} />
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
    </div>
  );
}

function ScreenSharePanel({ stream, owner, participants, remoteStreams, activeSpeakers, fullscreen, containerRef, onToggleFullscreen }) {
  return (
    <div
      ref={containerRef}
      className={cn(
        'relative mx-auto min-h-[220px] w-full max-w-[760px] overflow-hidden border border-sky-accent/40 bg-black shadow-[var(--shadow-card)]',
        fullscreen ? 'flex h-full max-w-none flex-1 flex-col rounded-none border-0 p-4' : 'aspect-video rounded-[var(--radius-md)]'
      )}
    >
      <video
        autoPlay
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-contain"
        ref={(element) => { if (element && element.srcObject !== stream) element.srcObject = stream; }}
      />
      <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur-md">
        <MonitorUp size={13} className="text-sky-accent" />
        {owner ? `${owner} is sharing` : 'You are sharing'}
      </div>
      <button
        type="button"
        onClick={onToggleFullscreen}
        aria-label={fullscreen ? 'Exit full screen' : 'View shared screen full screen'}
        title={fullscreen ? 'Exit full screen' : 'View shared screen full screen'}
        className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-black/80"
      >
        {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
      {fullscreen && (
        <div className="pointer-events-none absolute bottom-4 right-4 z-10 flex max-w-[calc(100%-32px)] flex-wrap justify-end gap-2">
          {participants.map((participant) => (
            <div key={participant} className="pointer-events-auto">
              <ParticipantTile
                peer={participant}
                stream={remoteStreams[participant]}
                compact
                speaking={activeSpeakers.includes(participant)}
              />
            </div>
          ))}
        </div>
      )}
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
