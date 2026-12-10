import { useMemo, useRef, useState } from 'react';
import { Film, Plus, X, Send, Heart, MessageCircle, Share2, ExternalLink, Check } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import { toEmbedUrl, extractReelId, canonicalReelUrl, loadReels, saveAddedReels } from '@/services/reels.js';
import { initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';


export default function Reels() {
  const { users, sendDm } = useCall();
  const [reels, setReels] = useState(loadReels);
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [shareFor, setShareFor] = useState(null); // reel url being shared
  const [sharedTo, setSharedTo] = useState([]);
  const feedRef = useRef(null);

  const items = useMemo(
    () => reels.map((r) => ({ ...r, embedUrl: toEmbedUrl(r.url) })).filter((r) => r.embedUrl),
    [reels]
  );

  function addReel(e) {
    e.preventDefault();
    const link = draft.trim();
    const id = extractReelId(link);
    if (!id) {
      setError('That does not look like an Instagram Reel link. Copy it from Instagram using Share > Copy link.');
      return;
    }
    const url = canonicalReelUrl(link);
    if (reels.some((r) => extractReelId(r.url) === id)) {
      setError('This reel is already in your feed.');
      return;
    }
    const reel = { id: `user-${id}-${Date.now()}`, url };
    const next = [...reels, reel];
    setReels(next);
    saveAddedReels(next);
    setDraft('');
    setError('');
    setAddOpen(false);
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' });
  }

  function removeReel(reel) {
    const next = reels.filter((r) => r.id !== reel.id);
    setReels(next);
    saveAddedReels(next);
  }

  function sendToFriend(friend) {
    if (!shareFor || sharedTo.includes(friend)) return;
    // Reuses the existing DM pipeline: the reel link travels as a normal
    // chat message and renders as a playable card on both sides.
    sendDm(shareFor);
    setSharedTo((prev) => [...prev, friend]);
  }

  return (
    <div className="relative h-full w-full bg-black">
      <div ref={feedRef} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {items.length === 0 && (
          <div className="grid h-full place-items-center px-6 text-center">
            <div>
              <Film size={34} className="mx-auto text-ink-3" />
              <p className="mt-3 text-sm font-semibold text-ink-1">Your feed is empty</p>
              <p className="mt-1 text-xs text-ink-3">Add a public Instagram Reel link to get started.</p>
            </div>
          </div>
        )}
        {items.map((reel) => (
          <div key={reel.id} className="relative h-full w-full snap-start snap-always">
            <iframe
              src={reel.embedUrl}
              title="Instagram reel"
              className="absolute inset-0 h-full w-full border-0"
              allowFullScreen
              loading="lazy"
            />
            {/* Right-side rail, Instagram Reels style */}
            <div className="absolute bottom-[calc(88px+env(safe-area-inset-bottom,0px))] right-2 z-10 flex flex-col items-center gap-5 sm:bottom-6 sm:right-4">
              <RailButton icon={Heart} label="Like" />
              <RailButton icon={MessageCircle} label="Comments" />
              <RailButton
                icon={sharedTo.length && shareFor !== reel.url ? Check : Share2}
                label={sharedTo.length && shareFor !== reel.url ? 'Sent' : 'Share'}
                onClick={() => { setShareFor(reel.url); setSharedTo([]); }}
              />
              <RailButton
                icon={ExternalLink}
                label="Open"
                onClick={() => window.open(reel.url, '_blank', 'noopener')}
              />
              {!String(reel.id).startsWith('default-') && (
                <RailButton icon={X} label="Remove" onClick={() => removeReel(reel)} />
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add reel */}
      <button
        onClick={() => setAddOpen(true)}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-3.5 py-2 text-[12px] font-semibold text-white shadow-[0_8px_24px_rgba(13,148,136,0.35)] transition-colors hover:bg-accent-500"
      >
        <Plus size={15} /> Add Reel
      </button>

      {addOpen && (
        <div className="absolute inset-0 z-30 grid place-items-end bg-black/60 p-4 backdrop-blur-[2px] sm:place-items-center" onClick={() => setAddOpen(false)}>
          <form
            onSubmit={addReel}
            className="w-full max-w-[420px] rounded-[var(--radius-lg)] border border-line bg-surface-1 p-5 shadow-[var(--shadow-pop)] animate-[pop-in_0.28s_var(--ease-out-soft)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-[15px] font-bold">Add a Reel</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">
              Paste any public Instagram Reel link. Copy it from Instagram using Share &gt; Copy link.
            </p>
            <input
              autoFocus
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setError(''); }}
              placeholder="https://www.instagram.com/reel/…"
              className="mt-4 h-11 w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3.5 text-[13px] text-ink-0 placeholder:text-ink-3 outline-none transition-colors focus:border-accent-500/70"
            />
            {error && <p className="mt-2 text-xs text-danger">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-[var(--radius-xs)] px-3.5 py-2 text-[12.5px] font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[var(--radius-xs)] bg-accent-600 px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-500"
              >
                Add to feed
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share drawer: pick a friend, the reel link goes to their chat */}
      {shareFor && (
        <div className="absolute inset-0 z-30 bg-black/60" onClick={() => setShareFor(null)}>
          <div
            className="absolute inset-x-0 bottom-0 flex max-h-[70%] flex-col rounded-t-[20px] border-t border-line bg-surface-1 shadow-[var(--shadow-pop)] animate-[fade-up_0.3s_var(--ease-out-soft)] sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[340px] sm:rounded-none sm:border-l sm:border-t-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h4 className="font-display text-sm font-bold">Share reel</h4>
              <button
                onClick={() => setShareFor(null)}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {users.length === 0 && (
                <p className="px-4 py-10 text-center text-xs leading-relaxed text-ink-3">
                  No friends online right now. People appear here once they are online.
                </p>
              )}
              {users.map((u) => (
                <button
                  key={u.name}
                  className="flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2.5 text-left transition-colors hover:bg-surface-2"
                  onClick={() => sendToFriend(u.name)}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent text-[12px] font-bold text-white">
                    {initials(u.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[13px] font-semibold text-ink-0">{u.name}</strong>
                    <span className="text-[11px] text-ink-3">Send to chat</span>
                  </span>
                  {sharedTo.includes(u.name)
                    ? <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success"><Check size={13} /> Sent</span>
                    : <Send size={15} className="text-accent-600 dark:text-accent-300" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RailButton({ icon: Icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1 text-[9px] font-semibold text-white/90 transition-transform active:scale-90"
    >
      <span className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.12] backdrop-blur-md transition-colors hover:bg-white/[0.22]">
        <Icon size={19} />
      </span>
      {label}
    </button>
  );
}
