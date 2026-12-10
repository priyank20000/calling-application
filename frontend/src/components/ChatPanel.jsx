import { useEffect, useRef, useState } from 'react';
import { X, Send, File as Smile, Maximize2, Minimize2 } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';

const EMOJIS = ['😀', '😂', '🥰', '😍', '😎', '🤔', '👍', '👏', '🙌', '🔥', '❤️', '🎉', '😅', '😊', '😭', '🤗', '💯', '✨', '😴', '🤝'];

export default function ChatPanel({ onClose }) {
  const { messages, name, sendChat, sendTyping, typingUsers } = useCall();
  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const typingRef = useRef(false);
  const panelRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, typingUsers.length]);

  useEffect(() => {
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === panelRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  async function toggleFullscreen() {
    if (!panelRef.current) return;
    try {
      if (document.fullscreenElement === panelRef.current) await document.exitFullscreen();
      else await panelRef.current.requestFullscreen();
    } catch {
      setFullscreen((f) => !f); // Fullscreen API unavailable (some mobile browsers)
    }
  }

  function send(text) {
    const clean = text.trim();
    if (!clean) return;
    sendChat(clean);
    setDraft('');
    setShowEmojis(false);
    if (typingRef.current) {
      typingRef.current = false;
      sendTyping(false);
    }
    inputRef.current?.focus();
  }

  function onDraftChange(value) {
    setDraft(value);
    const hasText = value.trim().length > 0;
    if (hasText && !typingRef.current) {
      typingRef.current = true;
      sendTyping(true);
    } else if (!hasText && typingRef.current) {
      typingRef.current = false;
      sendTyping(false);
    }
  }

  return (
    <div
      ref={panelRef}
      className={cn(
        'fixed bottom-[calc(156px+env(safe-area-inset-bottom,0px))] right-2 left-2 z-40 flex h-[min(440px,62vh)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface-1 shadow-[var(--shadow-pop)] animate-[fade-up_0.3s_var(--ease-out-soft)] sm:bottom-4 sm:left-auto sm:right-4 sm:w-[340px]',
        fullscreen && 'inset-0 h-dvh w-full max-w-none rounded-none border-0 sm:inset-0 sm:bottom-0 sm:left-0 sm:w-full'
      )}
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h4 className="font-display text-sm font-bold">Live chat</h4>
        <div className="flex items-center gap-1">
          <button
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit full screen' : 'Expand chat to full screen'}
            title={fullscreen ? 'Exit full screen' : 'Full screen'}
            className="grid h-8 w-8 place-items-center rounded-[var(--radius-xs)] text-ink-2 hover:bg-surface-2 hover:text-ink-0"
          >
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button onClick={onClose} aria-label="Close chat" className="grid h-8 w-8 place-items-center rounded-[var(--radius-xs)] text-ink-2 hover:bg-surface-2 hover:text-ink-0">
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3.5" ref={listRef}>
        {messages.length === 0 && typingUsers.length === 0 && (
          <p className="m-auto text-center text-xs leading-relaxed text-ink-3">No messages yet. Say hi with an emoji!</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn('flex max-w-[85%] items-end gap-2 text-left', m.sender === name && 'self-end flex-row-reverse text-right')}>
            <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[9px] font-bold', m.sender === name ? 'bg-surface-4 text-ink-0' : 'bg-accent-500/20 text-accent-600 dark:text-accent-300')}>
              {m.sender === name ? 'You' : initials(m.sender)}
            </span>
            <div className="flex min-w-0 flex-col">
              {m.sender !== name && <span className="text-[10px] text-ink-2">{m.sender}</span>}
              <p className={cn('mt-1 rounded-2xl px-3 py-2 text-[13px] leading-relaxed break-words', m.sender === name ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-0')}>{m.text}</p>
            </div>
          </div>
        ))}
        {typingUsers.map((u) => (
          <div key={`typing-${u}`} className="flex max-w-[85%] items-end gap-2 text-left">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/20 text-[9px] font-bold text-accent-600 dark:text-accent-300">{initials(u)}</span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[10px] text-ink-2">{u}</span>
              <p className="mt-1 inline-flex items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-xs italic text-ink-2">
                <span className="flex items-center gap-0.5">
                  <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out] rounded-full bg-accent-400" />
                  <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out_0.18s] rounded-full bg-accent-400" />
                  <i className="h-1 w-1 animate-[typing-bounce_1.1s_infinite_ease-in-out_0.36s] rounded-full bg-accent-400" />
                </span>
                Typing…
              </p>
            </div>
          </div>
        ))}
      </div>
      {showEmojis && (
        <div className="grid grid-cols-5 gap-0.5 border-t border-line px-2.5 py-2">
          {EMOJIS.map((e) => (
            <button key={e} type="button" className="rounded-lg p-1.5 text-xl transition-transform hover:scale-125 hover:bg-surface-2" onClick={() => onDraftChange(draft + e)}>{e}</button>
          ))}
        </div>
      )}
      <form className="flex items-center gap-1.5 border-t border-line p-2.5" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <button
          type="button"
          onClick={() => setShowEmojis((s) => !s)}
          aria-label="Emoji picker"
          className={cn('grid h-9 w-9 place-items-center rounded-full transition-colors', showEmojis ? 'bg-accent-500/15 text-accent-600 dark:text-accent-300' : 'text-accent-600 hover:bg-surface-2 dark:text-accent-300')}
        >
          <Smile size={18} />
        </button>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onBlur={() => { if (typingRef.current) { typingRef.current = false; sendTyping(false); } }}
          placeholder="Type a message…"
          maxLength={500}
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-3.5 text-[13px] text-ink-0 outline-none transition-colors focus:border-accent-500/70"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send"
          className="grid h-9 w-9 place-items-center rounded-full text-accent-600 transition-colors hover:bg-surface-2 disabled:opacity-35 dark:text-accent-300"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
