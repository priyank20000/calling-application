import { useEffect, useRef, useState } from 'react';
import { X, Send, File as Smile } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';
import { initials } from '../utils/format.js';

const EMOJIS = ['😀', '😂', '🥰', '😍', '😎', '🤔', '👍', '👏', '🙌', '🔥', '❤️', '🎉', '😅', '😊', '😭', '🤗', '💯', '✨', '😴', '🤝'];

export default function ChatPanel({ onClose }) {
  const { messages, name, sendChat, sendTyping, typingUsers } = useCall();
  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const typingRef = useRef(false);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, typingUsers.length]);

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
    <div className="chat-panel">
      <div className="chat-head">
        <h4>Live chat</h4>
        <button onClick={onClose} aria-label="Close chat"><X size={17} /></button>
      </div>
      <div className="chat-list" ref={listRef}>
        {messages.length === 0 && typingUsers.length === 0 && (
          <p className="chat-empty">No messages yet. Say hi with an emoji!</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg ${m.sender === name ? 'mine' : ''}`}>
            <span className="chat-msg-avatar avatar tiny">{m.sender === name ? 'You' : initials(m.sender)}</span>
            <div className="chat-msg-body">
              {m.sender !== name && <span className="chat-sender">{m.sender}</span>}
              <p>{m.text}</p>
            </div>
          </div>
        ))}
        {typingUsers.map(u => (
          <div key={`typing-${u}`} className="chat-msg">
            <span className="chat-msg-avatar avatar tiny">{initials(u)}</span>
            <div className="chat-msg-body">
              <span className="chat-sender">{u}</span>
              <p className="typing-bubble"><span className="typing-dots"><i /><i /><i /></span>Typing…</p>
            </div>
          </div>
        ))}
      </div>
      {showEmojis && (
        <div className="emoji-grid">
          {EMOJIS.map(e => <button key={e} type="button" onClick={() => onDraftChange(draft + e)}>{e}</button>)}
        </div>
      )}
      <form className="chat-input" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <button type="button" onClick={() => setShowEmojis(s => !s)} aria-label="Emoji picker" className={showEmojis ? 'active' : ''}><Smile size={19} /></button>
        <input
          ref={inputRef}
          value={draft}
          onChange={e => onDraftChange(e.target.value)}
          onBlur={() => { if (typingRef.current) { typingRef.current = false; sendTyping(false); } }}
          placeholder="Type a message…"
          maxLength={500}
        />
        <button type="submit" disabled={!draft.trim()} aria-label="Send"><Send size={17} /></button>
      </form>
    </div>
  );
}
