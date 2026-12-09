import { useEffect, useState } from 'react';
import { X, MessageCircle } from 'lucide-react';
import { fetchCallChat } from '../services/socket.js';
import { initials } from '../utils/format.js';

export default function CallHistoryChat({ call, onClose }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchCallChat(call.callId)
      .then(m => { if (alive) setMessages(m); })
      .catch(() => { if (alive) setMessages([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [call.callId]);

  return (
    <div className="history-chat-overlay" onClick={onClose}>
      <div className="history-chat" onClick={e => e.stopPropagation()}>
        <div className="chat-head">
          <h4>Chat · {call.caller} call</h4>
          <button onClick={onClose} aria-label="Close chat"><X size={17} /></button>
        </div>
        <div className="chat-list">
          {loading && <p className="chat-empty">Loading chat…</p>}
          {!loading && messages.length === 0 && <p className="chat-empty">No messages were sent in this call.</p>}
          {messages.map(m => (
            <div key={m._id} className="chat-msg">
              <span className="chat-msg-avatar avatar tiny">{initials(m.sender)}</span>
              <div className="chat-msg-body">
                <span className="chat-sender">{m.sender}</span>
                <p>{m.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
