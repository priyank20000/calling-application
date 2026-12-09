import { useState } from 'react';
import { AudioWaveform, Users, Factory as History, Settings, LogOut, Phone, Search, Smartphone, Monitor, Tablet, PhoneCall, MessageCircle, Moon, Sun, Signal } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { useTheme } from '@/context/ThemeContext.jsx';
import { initials, formatTime } from '@/utils/format.js';
import { deviceLabel } from '@/services/socket.js';
import { cn } from '@/lib/utils';
import ActiveCall from '@/components/ActiveCall.jsx';
import CallHistoryDetail from '@/components/CallHistoryDetail.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Switch } from '@/components/ui/controls.jsx';

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

const NAV = [
  { id: 'people', icon: Users, label: 'People' },
  { id: 'history', icon: History, label: 'Calls' },
  { id: 'settings', icon: Settings, label: 'Settings' }
];

function DeviceTag({ device }) {
  const Icon = DEVICE_ICONS[device] || Monitor;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-2">
      <Icon size={12} /> {deviceLabel(device)}
    </span>
  );
}

export default function Calls() {
  const { name, device, users, status, call, history, remoteAudioRef, logout, startCall, denoise, setDenoise } = useCall();
  const { isDark, toggleTheme } = useTheme();
  const [section, setSection] = useState('people');
  const [search, setSearch] = useState('');
  const [detailCall, setDetailCall] = useState(null);
  const MyDeviceIcon = DEVICE_ICONS[device] || Monitor;

  const filteredUsers = users.filter((u) => u.name.toLowerCase().includes(search.trim().toLowerCase()));

  const peoplePanel = (
    <>
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="font-display text-[17px] font-bold tracking-tight">People</h2>
          <p className="mt-0.5 text-xs text-ink-2">Choose someone to call</p>
        </div>
        <span className="rounded-full bg-success-dim px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">{users.length} online</span>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-xs)] border border-line bg-surface-2/60 px-3 py-2 text-[11.5px] font-semibold text-ink-1 xl:hidden">
        <Signal size={13} /> {status}
      </div>
      <div className="relative mt-3">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search people…"
          className="h-10 w-full rounded-[var(--radius-xs)] border border-line bg-surface-2/60 pl-10 pr-3 text-[13px] text-ink-0 placeholder:text-ink-3 outline-none transition-colors focus:border-accent-500/70"
        />
      </div>
      <div className="mt-3 flex flex-col gap-1">
        {users.length === 0 && (
          <div className="px-3 py-10 text-center">
            <PhoneCall size={20} className="mx-auto text-ink-3 opacity-70" />
            <p className="mt-3 text-[13px] font-semibold text-ink-1">No one else is online yet.</p>
            <span className="mt-1 block text-[11.5px] leading-relaxed text-ink-3">Invite a friend to join wave, and they will show up here.</span>
          </div>
        )}
        {filteredUsers.map((user) => (
          <div key={user.name} className="flex items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2.5 transition-colors hover:bg-surface-2">
            <span className="relative shrink-0">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-[13px] font-bold text-white">{initials(user.name)}</span>
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface-0 bg-success" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <strong className="block truncate text-[13.5px] font-semibold">{user.name}</strong>
              <span className="mt-1 flex items-center gap-1.5">
                <DeviceTag device={user.device} />
                <span className="text-[11px] text-ink-3">· Active now</span>
              </span>
            </div>
            <Button
              variant="secondary"
              size="icon"
              title={`Call ${user.name}`}
              onClick={() => startCall(user.name)}
              disabled={!!call}
              className="text-accent-600 hover:bg-accent-500/10 hover:text-accent-600 dark:text-accent-300 dark:hover:text-accent-300"
            >
              <Phone size={16} />
            </Button>
          </div>
        ))}
      </div>
    </>
  );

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
            <p className="text-[13px] font-semibold">Dark mode</p>
            <p className="mt-0.5 text-[11px] text-ink-2">Switch between light and dark appearance</p>
          </div>
          <Switch checked={isDark} onCheckedChange={toggleTheme} />
        </div>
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

  const panels = { people: peoplePanel, history: historyPanel, settings: settingsPanel };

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
            onClick={() => setSection(id)}
            className={cn(
              'flex w-[52px] flex-col items-center gap-1 rounded-[var(--radius-sm)] py-2.5 text-[9.5px] font-semibold transition-colors',
              section === id ? 'bg-accent-500/10 text-accent-600 dark:text-accent-300' : 'text-ink-2 hover:bg-surface-2 hover:text-ink-0'
            )}
          >
            <Icon size={19} strokeWidth={1.5} /> {label}
          </button>
        ))}
        <div className="mt-auto flex flex-col items-center gap-2">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {isDark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
          </Button>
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
          call ? 'hidden xl:flex' : 'flex'
        )}
      >
        {panels[section]}
      </div>

      {/* Stage */}
      <section className={cn('relative min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto', call ? 'flex p-0 lg:p-8' : 'hidden p-5 xl:flex lg:p-8')}>
        {call ? (
          <ActiveCall users={users} />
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
        className={cn('fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface-1/95 backdrop-blur-xl xl:hidden', call && 'hidden')}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {NAV.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1 py-3 text-[10px] font-semibold transition-colors active:scale-95',
              section === id ? 'text-accent-600 dark:text-accent-300' : 'text-ink-3'
            )}
            onClick={() => setSection(id)}
          >
            <Icon size={20} strokeWidth={1.5} /> {label}
          </button>
        ))}
      </nav>
    </main>
  );
}
