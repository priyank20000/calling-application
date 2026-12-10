import { useEffect, useRef, useState } from 'react';
import { Search, Phone, Video, ArrowLeft, Send, MessageSquare, Paperclip, X, Reply, Check, CheckCheck, Heart } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { initials, formatDateTime } from '@/utils/format.js';
import { deviceLabel } from '@/services/socket.js';
import { isReelLink, toEmbedUrl } from '@/services/reels.js';
import ReelCard from '@/components/ReelCard.jsx';
import CallEventBubble from '@/components/CallEventBubble.jsx';
import { cn } from '@/lib/utils';

// Instagram DM-style chat: user list on the left, conversation on the right,
// rounded bubbles, active status, and audio/video call buttons in the header.
// Adds Snapchat-style receipts, Instagram quote reply, and double-tap hearts.
export default function DmChat({ sidebarOnly = false }) {
  const {
    name, users, dmMessages, openDmChat, sendDm, startCall, call,
    dmReplyTo, startReply, cancelReply, toggleHeart, heartBurst, usersReadAt, messageStatus
  } = useCall();
  const [activePeer, setActivePeer] = useState(null);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [swipe, setSwipe] = useState(null); // { id, dx }
  const listRef = useRef(null);
  const attachmentRef = useRef(null);
  const swipeRef = useRef(null);
  const clickRef = useRef(null);
  const highlightTimerRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [dmMessages.length]);

  useEffect(() => () => clearTimeout(highlightTimerRef.current), []);

  function selectPeer(peer) {
    setActivePeer(peer);
    openDmChat(peer);
  }

  function submit(e) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !activePeer) return;
    sendDm(clean, dmReplyTo);
    setDraft('');
  }

  function chooseAttachment(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setAttachment({ name: file.name, size: file.size });
    event.target.value = '';
  }

  // Double-click / double-tap toggles a heart on the bubble.
  function handleBubbleClick(message) {
    const now = Date.now();
    const last = clickRef.current;
    if (last && last.id === message.id && now - last.at < 350) {
      clickRef.current = null;
      toggleHeart(message);
    } else {
      clickRef.current = { id: message.id, at: now };
    }
  }

  function onSwipeStart(event, message) {
    const point = event.touches?.[0] || event;
    swipeRef.current = { id: message.id, startX: point.clientX, message };
  }

  function onSwipeMove(event) {
    const state = swipeRef.current;
    if (!state) return;
    const point = event.touches?.[0] || event;
    const dx = Math.max(0, Math.min(80, point.clientX - state.startX));
    setSwipe({ id: state.id, dx });
  }

  function onSwipeEnd() {
    const state = swipeRef.current;
    swipeRef.current = null;
    setSwipe((current) => {
      if (state && current?.dx > 48) startReply(state.message);
      return null;
    });
  }

  function jumpToMessage(messageId) {
    if (!messageId) return;
    const node = listRef.current?.querySelector(`[data-mid="${messageId}"]`);
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedId(null), 1600);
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
                <span className="text-[12px] text-ink-3">Say hi — messages disappear after 24 hours.</span>
              </div>
            )}
            {dmMessages.map((m, i) => {
              const isCallEvent = m.type === 'call-event';
              const mine = m.from === name;
              const showTime = i === 0 || (m.createdAt && dmMessages[i - 1]?.createdAt && new Date(m.createdAt) - new Date(dmMessages[i - 1].createdAt) > 5 * 60 * 1000);
              const status = mine && !isCallEvent && !isReelLink(m.text) ? messageStatus(m, usersReadAt[activePeer]) : null;
              const swiping = swipe?.id === (m.id || `${m.createdAt}-${i}`) && swipe.dx > 4;
              const highlighted = m.id && highlightedId === m.id;
              return (
                <div key={m.callId || m.id || `${m.createdAt}-${i}`} data-mid={m.id} className="flex flex-col">
                  {showTime && m.createdAt && !isCallEvent && <span className="my-2 text-center text-[10.5px] font-medium text-ink-3">{formatDateTime(m.createdAt)}</span>}
                  {isCallEvent ? (
                    <CallEventBubble
                      event={m}
                      disabled={!!call}
                      isOutgoing={m.caller === name}
                      onCallAgain={() => startCall(activePeer, m.callType || 'audio')}
                    />
                  ) : (
                    <div
                      className={cn('group relative flex w-full items-end gap-2 rounded-[var(--radius-sm)] transition-colors duration-300', mine ? 'justify-end' : 'justify-start', highlighted && 'bg-accent-500/15 ring-2 ring-accent-500/60')}
                      onTouchStart={(e) => onSwipeStart(e, m)}
                      onTouchMove={onSwipeMove}
                      onTouchEnd={onSwipeEnd}
                      onTouchCancel={() => { swipeRef.current = null; setSwipe(null); }}
                    >
                      {!mine && <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-500/20 text-[9px] font-bold text-accent-600 dark:text-accent-300">{initials(m.from)}</span>}
                      {isReelLink(m.text) ? (
                        <ReelCard url={m.text} mine={mine} sender={m.from} />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBubbleClick(m)}
                          className={cn(
                            'relative block max-w-[78%] rounded-[22px] px-3.5 py-2 text-left text-[13.5px] leading-relaxed break-words transition-transform duration-150',
                            mine ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-0',
                            swiping && 'translate-x-[var(--swipe-dx)] ring-2 ring-accent-500/60'
                          )}
                          style={swiping ? { '--swipe-dx': `${swipe.dx}px` } : undefined}
                        >
                          {m.replyTo && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => { e.stopPropagation(); jumpToMessage(m.replyTo.id); }}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); jumpToMessage(m.replyTo.id); } }}
                              className={cn(
                                'mb-1.5 flex max-w-full flex-col gap-0.5 rounded-xl border-l-[3px] px-2 py-1 text-left',
                                mine ? 'border-white/70 bg-white/15 text-white' : 'border-accent-500 bg-surface-3/70 text-ink-0'
                              )}
                            >
                              <span className={cn('text-[10.5px] font-bold', mine ? 'text-white' : 'text-accent-600 dark:text-accent-300')}>{m.replyTo.senderName}</span>
                              <span className={cn('line-clamp-2 text-[11px]', mine ? 'text-white/85' : 'text-ink-2')}>{m.replyTo.text}</span>
                            </span>
                          )}
                          <span className="block">{m.text}</span>
                          {m.reaction && (
                            <span className="absolute -bottom-2.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-surface-0 bg-surface-1 shadow-sm">
                              <Heart size={12} className="fill-danger text-danger" />
                            </span>
                          )}
                          {heartBurst && heartBurst.messageId === m.id && (
                            <Heart
                              key={heartBurst.at ?? `${m.id}-heart`}
                              size={44}
                              className="pointer-events-none absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] fill-danger text-danger animate-[heart-pop_0.7s_var(--ease-out-soft)_forwards]"
                            />
                          )}
                        </button>
                      )}
                      {m.id && !isCallEvent && !isReelLink(m.text) && (
                        <span
                          role="button"
                          tabIndex={0}
                          title="Reply"
                          aria-label={`Reply to message from ${m.from}`}
                          onClick={(e) => { e.stopPropagation(); startReply(m); }}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); startReply(m); } }}
                          className="absolute -top-2 hidden h-7 w-7 place-items-center rounded-full border border-line bg-surface-1 text-ink-2 shadow-sm transition-colors hover:text-accent-600 md:grid dark:hover:text-accent-300"
                          style={mine ? { left: -34 } : { right: -34 }}
                        >
                          <Reply size={13} className={mine ? 'rotate-180' : ''} />
                        </span>
                      )}
                      {status && (
                        <span className={cn(
                          'absolute -bottom-4 flex items-center gap-1 text-[10px] font-medium',
                          mine ? 'right-0' : 'left-9',
                          status.label === 'Seen' ? 'text-accent-300' : 'text-ink-3'
                        )}>
                          {status.label === 'Seen' ? <CheckCheck size={12} /> : <Check size={12} />}
                          {status.label}
                          {status.at && <>· {new Date(status.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</>}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {dmReplyTo && (
            <div className="mx-3 flex items-center gap-2 rounded-[var(--radius-xs)] border border-accent-500/25 bg-accent-500/10 px-3 py-2 text-[11.5px] text-ink-1 sm:mx-4" aria-live="polite">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/20 text-accent-500">
                <Reply size={13} />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[11px] font-semibold text-accent-600 dark:text-accent-300">Replying to {dmReplyTo.senderName}</span>
                <span className="block truncate text-[11px] text-ink-2">{dmReplyTo.text}</span>
              </span>
              <button
                type="button"
                onClick={cancelReply}
                aria-label="Cancel reply"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-0"
              >
                <X size={13} />
              </button>
            </div>
          )}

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
