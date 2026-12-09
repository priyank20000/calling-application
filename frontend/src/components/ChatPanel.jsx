import { useEffect, useRef, useState } from 'react';
import { X, Send, File as Smile } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';

const EMOJIS = ['😀', '😂', '🥰', '😍', '😎', '🤔', '👍', '👏', '🙌', '🔥', '❤️', '🎉', '😅', '😊', '😭', '🤗', '💯', '✨', '😴', '🤝'];

export default function ChatPanel({ onClose }) {
  const { messages, name, sendChat } = useCall();
  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  function send(text) {
    const clean = text.trim();
    if (!clean) return;
    sendChat(clean);
    setDraft('');
    setShowEmojis(false);
    inputRef.current?.focus();
  }

  return (
    <div className="chat-panel">
      <div className="chat-head">
        <h4>Live chat</h4>
        <button onClick={onClose} aria-label="Close chat"><X size={17} /></button>
      </div>
      <div className="chat-list" ref={listRef}>
        {messages.length === 0 && <p className="chat-empty">No messages yet. Say hi with an emoji!</p>}
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg ${m.sender === name ? 'mine' : ''}`}>
            <span className="chat-sender">{m.sender === name ? 'You' : m.sender}</span>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      {showEmojis && (
        <div className="emoji-grid">
          {EMOJIS.map(e => <button key={e} onClick={() => setDraft(d => d + e)}>{e}</button>)}
        </div>
      )}
      <form className="chat-input" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <button type="button" onClick={() => setShowEmojis(s => !s)} aria-label="Emoji picker" className={showEmojis ? 'active' : ''}><Smile size={19} /></button>
        <input ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Type a message…" maxLength={500} />
        <button type="submit" disabled={!draft.trim()} aria-label="Send"><Send size={17} /></button>
      </form>
    </div>
  );
}
