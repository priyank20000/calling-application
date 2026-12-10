import { useEffect, useRef, useState } from 'react';
import { Search, Phone, Video, ArrowLeft, Send, MessageSquare, Paperclip, X } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { initials, formatDateTime } from '@/utils/format.js';
import { deviceLabel } from '@/services/socket.js';
import { isReelLink, toEmbedUrl } from '@/services/reels.js';
import ReelCard from '@/components/ReelCard.jsx';
import CallEventBubble from '@/components/CallEventBubble.jsx';
import { cn } from '@/lib/utils';

// Instagram DM-style chat: user list on the left, conversation on the right,
// rounded bubbles, active status, and audio/video call buttons in the header.
export default function DmChat({ sidebarOnly = false }) {
  const { name, users, dmMessages, openDmChat, sendDm, startCall, call } = useCall();
  const [activePeer, setActivePeer] = useState(null);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [attachment, setAttachment] = useState(null);
  const listRef = useRef(null);
  const attachmentRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [dmMessages.length]);

  function selectPeer(peer) {
    setActivePeer(peer);
    openDmChat(peer);
  }

  function submit(e) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !activePeer) return;
    sendDm(clean);
    setDraft('');
  }

  function chooseAttachment(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setAttachment({ name: file.name, size: file.size });
    event.target.value = '';
  }

  const filtered = users.filter((u) => u.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* User list */}
      <div className={cn(
        'flex w-full flex-col overflow-y-auto px-4 pb-6 pt-[calc(20px+env(safe-area-inset-top,0px))] sm:pt-5',
        sidebarOnly ? 'xl:w-full xl:border-r-0' : 'xl:w-[280px] xl:shrink-0 xl:border-r xl:border-line',
        activePeer && 'hidden xl:flex'
      )}>
        <h2 className="px-1 font-display text-[17px] font-bold tracking-tight">Chat</h2>
        <p className="mt-0.5 px-1 text-xs text-ink-2">Your direct messages</p>
        <div className="relative mt-3">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            className="h-10 w-full rounded-[var(--radius-xs)] border border-line bg-surface-2/60 pl-10 pr-3 text-[13px] text-ink-0 placeholder:text-ink-3 outline-none transition-colors focus:border-accent-500/70"
          />
        </div>
        <div className="mt-3 flex flex-col gap-0.5">
          {users.length === 0 && (
            <p className="px-3 py-10 text-center text-[12px] leading-relaxed text-ink-3">No conversations yet. People you follow who are online will appear here.</p>
          )}
          {filtered.map((user) => (
            <button
              key={user.name}
              onClick={() => selectPeer(user.name)}
              className={cn(
                'flex items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2.5 text-left transition-colors hover:bg-surface-2',
                activePeer === user.name && 'bg-surface-2'
              )}
            >
              <span className="relative shrink-0">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-[13px] font-bold text-white">{initials(user.name)}</span>
                <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-surface-1 bg-success" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <strong className="block truncate text-[13.5px] font-semibold">{user.name}</strong>
                <span className="mt-0.5 block text-[11.5px] text-ink-3">{deviceLabel(user.device)} · Active now</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Conversation */}
      {!sidebarOnly && activePeer ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2.5 pt-[calc(12px+env(safe-area-inset-top,0px))] sm:px-4 sm:pt-2.5">
            <button
              onClick={() => { setActivePeer(null); openDmChat(null); }}
              aria-label="Back to chats"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink-0 xl:hidden"
            >
              <ArrowLeft size={18} />
            </button>
            <span className="relative shrink-0">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-[11px] font-bold text-white">{initials(activePeer)}</span>
              <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface-1 bg-success" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <strong className="block truncate text-[13.5px] font-semibold">{activePeer}</strong>
              <span className="text-[11px] text-success">Active now</span>
            </div>
            <button
              title={`Voice call ${activePeer}`}
              aria-label={`Audio call ${activePeer}`}
              disabled={!!call}
              onClick={() => startCall(activePeer)}
              className="grid h-9 w-9 place-items-center rounded-full text-ink-1 transition-colors hover:bg-surface-2 hover:text-accent-600 disabled:opacity-35 dark:hover:text-accent-300"
            >
              <Phone size={19} strokeWidth={1.7} />
            </button>
            <button
              title={`Video call ${activePeer}`}
              aria-label={`Video call ${activePeer}`}
              disabled
              className="grid h-9 w-9 place-items-center rounded-full text-ink-1 opacity-35"
            >
              <Video size={19} strokeWidth={1.7} />
            </button>
          </div>

          <div ref={listRef} className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4 sm:px-4">
            {dmMessages.length === 0 && (
              <div className="m-auto flex flex-col items-center gap-2 text-center">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-xl font-bold text-white">{initials(activePeer)}</span>
                <p className="text-[14px] font-semibold">{activePeer}</p>
                <span className="text-[12px] text-ink-3">Say hi — messages stay in this conversation.</span>
              </div>
            )}
            {dmMessages.map((m, i) => {
              const isCallEvent = m.type === 'call-event';
              const mine = m.from === name;
              const showTime = i === 0 || (m.createdAt && dmMessages[i - 1]?.createdAt && new Date(m.createdAt) - new Date(dmMessages[i - 1].createdAt) > 5 * 60 * 1000);
              return (
                <div key={m.callId || `${m.createdAt}-${i}`} className="flex flex-col">
                  {showTime && m.createdAt && !isCallEvent && <span className="my-2 text-center text-[10.5px] font-medium text-ink-3">{formatDateTime(m.createdAt)}</span>}
                  {isCallEvent ? (
                    <CallEventBubble
                      event={m}
                      disabled={!!call}
                      isOutgoing={m.caller === name}
                      onCallAgain={() => startCall(activePeer, m.callType || 'audio')}
                    />
                  ) : (
                    <div className={cn('flex w-full items-end gap-2', mine ? 'justify-end' : 'justify-start')}>
                      {!mine && <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-500/20 text-[9px] font-bold text-accent-600 dark:text-accent-300">{initials(m.from)}</span>}
                      {isReelLink(m.text) ? (
                        <ReelCard url={m.text} mine={mine} sender={m.from} />
                      ) : (
                        <p className={cn('max-w-[78%] rounded-[22px] px-3.5 py-2 text-[13.5px] leading-relaxed break-words', mine ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-0')}>{m.text}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {attachment && (
            <div className="mx-3 flex items-center gap-2 rounded-[var(--radius-xs)] border border-accent-500/25 bg-accent-500/10 px-3 py-2 text-[11.5px] text-ink-1 sm:mx-4" aria-live="polite">
              <Paperclip size={14} className="shrink-0 text-accent-500" />
              <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove selected attachment"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-0"
              >
                <X size={13} />
              </button>
            </div>
          )}
          <form
            onSubmit={submit}
            className="flex items-center gap-2 px-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-2 sm:px-4 sm:pb-3"
          >
            <button
              type="button"
              aria-label="Add attachment"
              title="Choose an attachment"
              onClick={() => attachmentRef.current?.click()}
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-0',
                attachment && 'bg-accent-500/15 text-accent-500'
              )}
            >
              <Paperclip size={18} />
            </button>
            <input
              ref={attachmentRef}
              type="file"
              accept="image/*,video/*,audio/*,.pdf"
              onChange={chooseAttachment}
              className="hidden"
              tabIndex={-1}
            />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message…"
              maxLength={500}
              className="h-11 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-4 text-[13.5px] text-ink-0 outline-none transition-colors focus:border-accent-500/70"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send message"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-accent-600 transition-colors hover:bg-surface-2 disabled:opacity-35 dark:text-accent-300"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      ) : !sidebarOnly ? (
        <div className="hidden min-w-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center xl:flex">
          <div className="grid h-20 w-20 place-items-center rounded-full border-2 border-ink-0">
            <MessageSquare size={30} className="text-ink-1" />
          </div>
          <p className="text-[19px] font-light">Your messages</p>
          <p className="max-w-[260px] text-[13px] leading-relaxed text-ink-2">Send a private photo or message to a friend.</p>
          {users[0] && (
            <button
              onClick={() => selectPeer(users[0].name)}
              className="mt-2 rounded-[var(--radius-xs)] bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-accent-500"
            >
              Send message
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
