import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchCallChat } from '@/services/socket.js';
import { initials } from '@/utils/format.js';

export default function CallHistoryChat({ call, onClose }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchCallChat(call.callId)
      .then((m) => { if (alive) setMessages(m); })
      .catch(() => { if (alive) setMessages([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [call.callId]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-[4px] animate-[pop-in_0.25s_var(--ease-out-soft)]" onClick={onClose}>
      <div className="flex h-[440px] max-h-[82dvh] w-[min(390px,100%)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface-1 shadow-[var(--shadow-pop)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
          <h4 className="font-display text-sm font-bold">Chat · {call.caller} call</h4>
          <button onClick={onClose} aria-label="Close chat" className="grid h-8 w-8 place-items-center rounded-full text-ink-2 hover:bg-surface-3 hover:text-ink-0">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3.5">
          {loading && <p className="m-auto text-xs text-ink-3">Loading chat…</p>}
          {!loading && messages.length === 0 && <p className="m-auto text-center text-xs text-ink-3">No messages were sent in this call.</p>}
          {messages.map((m) => (
            <div key={m._id} className="flex max-w-[85%] items-end gap-2 text-left">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-500/20 text-[9px] font-bold text-brand-300">{initials(m.sender)}</span>
              <div className="flex min-w-0 flex-col">
                <span className="text-[10px] text-ink-2">{m.sender}</span>
                <p className="mt-1 rounded-2xl bg-surface-3 px-3 py-2 text-[13px] leading-relaxed break-words text-ink-0">{m.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
