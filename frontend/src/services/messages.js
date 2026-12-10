// Local message bookkeeping for DMs: stable client-side ids, Snapchat-style
// read receipts, heart reactions, quote replies, and a 24-hour expiry window
// that mirrors the server's TTL so old chats disappear everywhere at once.

const THREAD_KEY = 'wave-dm-messages';
const REACTIONS_KEY = 'wave-dm-reactions';
const EXPIRY_WINDOW_MS = 24 * 60 * 60 * 1000;

function readJson(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage unavailable; the session keeps working in memory
  }
}

// The server does not issue ids for live DM messages, so every client stamps
// its own. Both sides of a conversation agree because the id travels inside
// the message payload itself.
export function withMessageId(message) {
  if (!message || message.id) return message;
  return { ...message, id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}` };
}

export function isExpired(createdAt) {
  const time = new Date(createdAt || 0).getTime();
  return !time || Date.now() - time > EXPIRY_WINDOW_MS;
}

export function pruneExpired(messages) {
  return (messages || []).filter((m) => m?.createdAt && !isExpired(m.createdAt));
}

export function loadThreads() {
  const threads = readJson(THREAD_KEY, {});
  const cleaned = {};
  for (const [peer, messages] of Object.entries(threads)) {
    const alive = pruneExpired(messages);
    if (alive.length) cleaned[peer] = alive;
  }
  return cleaned;
}

export function saveThread(peer, messages) {
  const threads = loadThreads();
  if (messages.length) threads[peer] = messages.slice(-200);
  else delete threads[peer];
  return writeJson(THREAD_KEY, threads);
}

export function dropThread(peer) {
  const threads = loadThreads();
  delete threads[peer];
  writeJson(THREAD_KEY, threads);
  const reactions = readJson(REACTIONS_KEY, {});
  delete reactions[peer];
  writeJson(REACTIONS_KEY, reactions);
}

export function loadReactions() {
  const stored = readJson(REACTIONS_KEY, {});
  const cleaned = {};
  for (const [peer, map] of Object.entries(stored)) {
    const alive = Object.fromEntries(
      Object.entries(map || {}).filter(([, reactedAt]) => !isExpired(reactedAt))
    );
    if (Object.keys(alive).length) cleaned[peer] = alive;
  }
  return cleaned;
}

export function saveReaction(peer, messageId, reactedAt) {
  const reactions = loadReactions();
  const map = reactions[peer] || {};
  if (reactedAt) map[messageId] = reactedAt;
  else delete map[messageId];
  reactions[peer] = map;
  return writeJson(REACTIONS_KEY, reactions);
}

// The peer opened our chat: everything WE sent flips to Seen. On this device
// that means every message not from the peer.
export function markThreadRead(peer, messages, readAt) {
  const updated = (messages || []).map((m) =>
    m.type !== 'call-event' && m.from !== peer && !m.readAt ? { ...m, readAt } : m
  );
  saveThread(peer, updated);
  return updated;
}

export function applyReaction(messages, messageId, reactedAt) {
  return (messages || []).map((m) =>
    m.id === messageId ? { ...m, reaction: reactedAt || null } : m
  );
}
