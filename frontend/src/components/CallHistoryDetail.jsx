import { useEffect, useState } from 'react';
import { ArrowLeft, PhoneOutgoing, PhoneIncoming, PhoneMissed, Clock, CalendarDays, Disc } from 'lucide-react';
import { fetchCallChat } from '@/services/socket.js';
import { initials, formatTime, formatDateTime } from '@/utils/format.js';

const STATUS_META = {
  completed: { label: 'Completed', cls: 'bg-success-dim text-emerald-600 dark:text-emerald-400' },
  missed: { label: 'Missed', cls: 'bg-danger-dim text-danger' },
  rejected: { label: 'Declined', cls: 'bg-warning/15 text-warning' }
};

function typeIcon(item, name) {
  if (item.status === 'missed') return <PhoneMissed size={15} className="text-danger" />;
  return item.caller === name
    ? <PhoneOutgoing size={15} className="text-accent-600 dark:text-accent-300" />
    : <PhoneIncoming size={15} className="text-accent-600 dark:text-accent-300" />;
}

export default function CallHistoryDetail({ call, name, onBack }) {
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

  const meta = STATUS_META[call.status] || STATUS_META.completed;
  const others = call.participants?.length
    ? call.participants.filter((p) => p !== name).join(', ')
    : call.caller === name ? call.receiver : call.caller;

  return (
    <div className="flex h-full flex-col animate-[fade-up_0.3s_var(--ease-out-soft)]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <button onClick={onBack} aria-label="Back to history" className="grid h-8 w-8 place-items-center rounded-[var(--radius-xs)] text-ink-2 hover:bg-surface-2 hover:text-ink-0">
          <ArrowLeft size={17} />
        </button>
        <h3 className="font-display text-[15px] font-bold">Call details</h3>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex flex-col items-center text-center">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-2xl font-bold text-white">
            {initials(others)}
          </span>
          <h4 className="mt-3 font-display text-lg font-bold">{others || 'Unknown'}</h4>
          <span className={`mt-2 rounded-full px-3 py-1 text-[11px] font-bold ${meta.cls}`}>{meta.label}</span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <div className="rounded-[var(--radius-sm)] border border-line bg-surface-2/60 p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-2"><CalendarDays size={12} /> Date</div>
            <p className="mt-1.5 text-[13px] font-semibold text-ink-0">{formatDateTime(call.startedAt || call.createdAt)}</p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-line bg-surface-2/60 p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-2"><Clock size={12} /> Duration</div>
            <p className="mt-1.5 text-[13px] font-semibold text-ink-0">{formatTime(call.durationSeconds || 0)}</p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-surface-2/60 p-3">
          {typeIcon(call, name)}
          <span className="text-[12.5px] text-ink-1">
            {call.caller === name ? 'Outgoing call' : 'Incoming call'} · hosted by <strong className="font-semibold text-ink-0">{call.caller}</strong>
          </span>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-[var(--radius-sm)] border border-dashed border-line p-3">
          <Disc size={14} className="text-ink-3" />
          <span className="text-[12px] text-ink-3">No call recording available for this call.</span>
        </div>

        <h5 className="mb-2 mt-6 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">Conversation</h5>
        <div className="flex flex-col gap-2.5">
          {loading && <p className="py-6 text-center text-xs text-ink-3">Loading conversation…</p>}
          {!loading && messages.length === 0 && (
            <p className="py-6 text-center text-xs text-ink-3">No messages were sent during this call.</p>
          )}
          {messages.map((m) => (
            <div key={m._id} className="flex max-w-[90%] items-end gap-2 text-left">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/20 text-[9px] font-bold text-accent-600 dark:text-accent-300">{initials(m.sender)}</span>
              <div className="flex min-w-0 flex-col">
                <span className="text-[10px] text-ink-2">{m.sender}</span>
                <p className="mt-1 rounded-2xl bg-surface-2 px-3 py-2 text-[13px] leading-relaxed break-words text-ink-0">{m.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
