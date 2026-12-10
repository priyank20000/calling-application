import { useState } from 'react';
import { Instagram, X, ExternalLink } from 'lucide-react';
import { toEmbedUrl } from '@/services/reels.js';
import { initials } from '@/utils/format.js';
import { cn } from '@/lib/utils';

// Shared-reel message in chat: collapsed Instagram-style card that expands
// into the official embed when tapped.
export default function ReelCard({ url, mine, sender }) {
  const [open, setOpen] = useState(false);
  const embedUrl = toEmbedUrl(url);
  const reelId = url.match(/reel\/([A-Za-z0-9_-]+)/)?.[1] || 'reel';

  if (!embedUrl) {
    return <p className="max-w-[78%] rounded-[22px] bg-surface-2 px-3.5 py-2 text-[13.5px] break-words text-ink-0">{url}</p>;
  }

  return (
    <div className={cn('w-[min(300px,80%)]', mine && 'flex flex-col items-end')}>
      {!mine && sender && (
        <span className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold text-ink-2">
          <Instagram size={11} className="text-accent-500" /> {initials(sender)} shared a reel
        </span>
      )}
      {open ? (
        <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-line bg-black shadow-[var(--shadow-card)]" style={{ aspectRatio: '9 / 16' }}>
          <iframe
            src={embedUrl}
            title="Instagram reel"
            className="absolute inset-0 h-full w-full border-0"
            allowFullScreen
          />
          <button
            onClick={() => setOpen(false)}
            aria-label="Close reel"
            className="absolute right-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-black/80"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="group flex w-full items-center gap-3 overflow-hidden rounded-[var(--radius-md)] border border-line bg-gradient-to-br from-surface-2 to-surface-3 p-3 text-left transition-all hover:border-accent-500/50 hover:shadow-[var(--shadow-card)]"
        >
          <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-[var(--radius-xs)] bg-gradient-to-br from-accent-500 to-sky-accent text-white">
            <Instagram size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-[13px] font-bold text-ink-0">Instagram Reel</strong>
            <span className="mt-0.5 block truncate text-[11px] text-ink-3">reel/{reelId}</span>
          </span>
          <ExternalLink size={15} className="shrink-0 text-ink-3 transition-colors group-hover:text-accent-500" />
        </button>
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 inline-block text-[10px] font-medium text-ink-3 transition-colors hover:text-accent-500"
      >
        Watch on Instagram
      </a>
    </div>
  );
}
