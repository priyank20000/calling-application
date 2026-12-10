// Instagram Reel link handling: parses pasted links into the official embed
// URL format so the feed can render public reels without any API keys, and
// keeps the user's added reels in localStorage (no database).
// https://www.instagram.com/reel/<id>/  ->  https://www.instagram.com/reel/<id>/embed/

const REEL_ID_RE = /instagram\.com\/(?:[\w.\-]+\/)?(?:reel|reels)\/([A-Za-z0-9_-]+)/;
const STORAGE_KEY = 'wave-reels';

export function extractReelId(url) {
  const match = String(url || '').match(REEL_ID_RE);
  return match ? match[1] : null;
}

export function toEmbedUrl(url) {
  const id = extractReelId(url);
  return id ? `https://www.instagram.com/reel/${id}/embed/` : null;
}

export function canonicalReelUrl(url) {
  const id = extractReelId(url);
  return id ? `https://www.instagram.com/reel/${id}/` : null;
}

// A message that is just a reel link renders as a playable reel card in chat.
export function isReelLink(text) {
  return /^\s*https:\/\/(www\.)?instagram\.com\/(?:reel|reels)\/[A-Za-z0-9_-]+\/?\s*$/.test(String(text || ''));
}

// Well-known public reels so a fresh feed is never empty. These live in
// memory only; anything the user adds themselves is kept in localStorage.
export const DEFAULT_REELS = [
  { id: 'default-1', url: 'https://www.instagram.com/reel/C2yYVpSLrOz/' },
  { id: 'default-2', url: 'https://www.instagram.com/reel/C3JhMQVPYB5/' },
  { id: 'default-3', url: 'https://www.instagram.com/reel/C29wRXtLdEa/' },
  { id: 'default-4', url: 'https://www.instagram.com/reel/C2_-AAbPkqM/' },
  { id: 'default-5', url: 'https://www.instagram.com/reel/C3QYwBqMB4X/' }
];

export function loadReels() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [...DEFAULT_REELS];
    const added = parsed.filter((r) => r && r.id && r.url && extractReelId(r.url));
    return [...DEFAULT_REELS, ...added];
  } catch {
    return [...DEFAULT_REELS];
  }
}

export function saveAddedReels(reels) {
  try {
    const added = reels.filter((r) => !String(r.id).startsWith('default-'));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(added));
  } catch { /* storage unavailable; the feed still works this session */ }
}
