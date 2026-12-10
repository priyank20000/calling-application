import { useState } from 'react';
import { AudioWaveform, MessageCircle as Chat, Factory as History, Settings, LogOut, PhoneCall, MessageCircle, Film as ReelsIcon } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { initials, formatTime } from '@/utils/format.js';
import { cn } from '@/lib/utils';
import ActiveCall from '@/components/ActiveCall.jsx';
import CallHistoryDetail from '@/components/CallHistoryDetail.jsx';
import DmChat from '@/components/DmChat.jsx';
import InstallPrompt from '@/components/InstallPrompt.jsx';
import MinimizedCall from '@/components/MinimizedCall.jsx';
import Reels from '@/pages/Reels.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Switch } from '@/components/ui/controls.jsx';

const NAV = [
  { id: 'chat', icon: Chat, label: 'Chat' },
  { id: 'reels', icon: ReelsIcon, label: 'Reels' },
  { id: 'history', icon: History, label: 'Calls' },
  { id: 'settings', icon: Settings, label: 'Settings' }
];

export default function Calls() {
  const { name, users, status, call, history, remoteAudioRef, logout, denoise, setDenoise } = useCall();
  const [section, setSection] = useState('chat');
  const [callMinimized, setCallMinimized] = useState(false);
  const [detailCall, setDetailCall] = useState(null);

  function selectSection(nextSection) {
    setSection(nextSection);
    setCallMinimized(nextSection === 'chat' && !!call);
  }

  function minimizeCall() {
    setSection('chat');
    setCallMinimized(true);
  }

  const chatPanel = <DmChat sidebarOnly={!!call && !callMinimized} />;

  const reelsPanel = <Reels />;

  const historyPanel = (
    <>
      <h2 className="px-1 font-display text-[17px] font-bold tracking-tight">Recent calls</h2>
      <div className="mt-4 flex flex-col gap-1">
        {history.length === 0 && (
          <div className="px-3 py-10 text-center">
            <PhoneCall size={20} className="mx-auto text-ink-3 opacity-70" />
            <p className="mt-3 text-[13px] font-semibold text-ink-1">No recent calls</p>
            <span className="mt-1 block text-[11.5px] leading-relaxed text-ink-3">Your call history will appear here after your first call.</span>
          </div>
        )}
        {history.map((item) => {
          const others = item.participants?.length
            ? item.participants.filter((p) => p !== name).join(', ')
            : item.caller === name ? item.receiver : item.caller;
          return (
            <button
              key={item._id || item.callId}
              className="flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2.5 text-left transition-colors hover:bg-surface-2"
              onClick={() => setDetailCall(item)}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-500/15 text-[10.5px] font-bold text-accent-600 dark:text-accent-300">{initials(others)}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <strong className="block truncate text-[13px] font-semibold text-ink-0">{others}</strong>
                <span className="mt-0.5 block text-[11px] capitalize text-ink-2">{item.status} · {item.durationSeconds ? formatTime(item.durationSeconds) : '0:00'}</span>
              </span>
              <MessageCircle size={15} className="shrink-0 text-ink-3" />
            </button>
          );
        })}
      </div>
    </>
  );

  const settingsPanel = (
    <>
      <h2 className="px-1 font-display text-[17px] font-bold tracking-tight">Settings</h2>
      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-surface-2/50 px-3.5 py-3">
          <div>
            <p className="text-[13px] font-semibold">Noise cancellation</p>
            <p className="mt-0.5 text-[11px] text-ink-2">Suppress steady background noise on your mic</p>
          </div>
          <Switch checked={denoise} onCheckedChange={setDenoise} />
        </div>
        <div className="rounded-[var(--radius-sm)] border border-dashed border-line px-3.5 py-3 text-[12px] text-ink-3">
          Admin tools are not available in this workspace yet.
        </div>
        <Button variant="secondary" className="mt-2" onClick={logout}>
          <LogOut size={15} /> Log out
        </Button>
      </div>
    </>
  );

  const panels = { chat: chatPanel, reels: reelsPanel, history: historyPanel, settings: settingsPanel };

  return (
    <main className="flex h-dvh overflow-hidden">
      {/* Nav rail (desktop) */}
      <nav className="hidden w-[68px] shrink-0 flex-col items-center gap-2 border-r border-line bg-surface-1 py-4 xl:flex">
        <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-accent-600 text-white">
          <AudioWaveform size={19} />
        </div>
        {NAV.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => selectSection(id)}
            className={cn(
              'flex w-[52px] flex-col items-center gap-1 rounded-[var(--radius-sm)] py-2.5 text-[9.5px] font-semibold transition-colors',
              section === id ? 'bg-accent-500/10 text-accent-600 dark:text-accent-300' : 'text-ink-2 hover:bg-surface-2 hover:text-ink-0'
            )}
          >
            <Icon size={19} strokeWidth={1.5} /> {label}
          </button>
        ))}
        <div className="mt-auto flex flex-col items-center gap-2">
          <Button variant="ghost" size="icon" onClick={logout} title="Log out">
            <LogOut size={17} strokeWidth={1.5} />
          </Button>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-[11px] font-bold text-white">{initials(name)}</span>
        </div>
      </nav>

      {/* List panel */}
      <div
        className={cn(
          'flex-col overflow-y-auto border-r border-line bg-surface-1 px-4 pb-6 pt-[calc(20px+env(safe-area-inset-top,0px))] xl:static xl:z-auto xl:w-[320px] xl:shrink-0 xl:py-5',
          'fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom,0px))] top-0 z-30 bg-surface-0',
          call && !callMinimized ? 'hidden xl:flex' : section === 'chat' || section === 'reels' ? 'hidden' : 'flex'
        )}
      >
        {panels[section]}
      </div>

      {/* Stage */}
      <section className={cn(
        'relative min-w-0 flex-1 flex-col overflow-hidden',
        call
          ? cn('flex p-0 lg:p-8', callMinimized && section === 'chat' && 'pb-[calc(62px+env(safe-area-inset-bottom,0px))] xl:pb-0')
          : section === 'chat' ? 'flex pb-[calc(62px+env(safe-area-inset-bottom,0px))] xl:pb-0'
          : section === 'reels' ? 'flex'
          : 'hidden items-center justify-center overflow-y-auto p-5 xl:flex lg:p-8'
      )}>
        {call && callMinimized && section === 'chat' ? (
          <>
            <DmChat />
            <MinimizedCall onExpand={() => setCallMinimized(false)} />
          </>
        ) : call ? (
          <ActiveCall users={users} onMinimize={minimizeCall} />
        ) : section === 'chat' ? (
          <DmChat />
        ) : section === 'reels' ? (
          <Reels />
        ) : (
          <div className="max-w-[440px] animate-[fade-up_0.4s_var(--ease-out-soft)] text-center">
            <div className="mx-auto mb-6 grid h-24 w-24 place-items-center rounded-[28px] bg-accent-600 shadow-[0_16px_40px_rgba(13,148,136,0.3)]">
              <AudioWaveform size={38} className="text-white" />
            </div>
            <h1 className="font-display text-[clamp(24px,3vw,32px)] font-extrabold tracking-tight">Hear from your people.</h1>
            <p className="mt-3 text-sm leading-[1.7] text-ink-2">Select someone to start a private voice call, or invite up to 5 people into a group call.</p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface-2/60 px-3.5 py-2 text-[11.5px] font-semibold text-ink-1">
              <span className="h-2 w-2 rounded-full bg-success" />{status}
            </div>
          </div>
        )}
        <audio id="remote-audio" ref={remoteAudioRef} autoPlay playsInline />
      </section>

      {/* Call history detail: slide-over drawer */}
      {detailCall && (
        <div className="fixed inset-0 z-45 bg-black/40" onClick={() => setDetailCall(null)}>
          <div
            className="absolute inset-y-0 right-0 flex w-[min(420px,100vw)] flex-col border-l border-line bg-surface-0 shadow-[var(--shadow-pop)] animate-[slide-in-right_0.3s_var(--ease-out-soft)]"
            onClick={(e) => e.stopPropagation()}
          >
            <CallHistoryDetail call={detailCall} name={name} onBack={() => setDetailCall(null)} />
          </div>
        </div>
      )}

      {/* Mobile bottom nav */}
      <nav
        className={cn('fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface-1/95 backdrop-blur-xl xl:hidden', call && (!callMinimized || section !== 'chat') && 'hidden')}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {NAV.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1 py-3 text-[10px] font-semibold transition-colors active:scale-95',
              section === id ? 'text-accent-600 dark:text-accent-300' : 'text-ink-3'
            )}
            onClick={() => selectSection(id)}
          >
            <Icon size={20} strokeWidth={1.5} /> {label}
          </button>
        ))}
      </nav>

      <InstallPrompt />
    </main>
  );
}
