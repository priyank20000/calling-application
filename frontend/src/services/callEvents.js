const STORAGE_KEY = 'wave-call-events';

function readStoredEvents() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((event) => event?.type === 'call-event' && event.callId) : [];
  } catch {
    return [];
  }
}

export function getCallEvents() {
  return readStoredEvents();
}

export function saveCallEvent(event) {
  const events = readStoredEvents().filter((stored) => stored.callId !== event.callId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...events, event].slice(-200)));
  } catch {
    // The current session still shows the event when storage is unavailable.
  }
  return event;
}

export function mergeConversationItems(messages, events, name, peer) {
  const callEvents = events.filter((event) => (
    event.participants?.includes(name) && event.participants?.includes(peer)
  ));
  return [...messages, ...callEvents].sort((a, b) => {
    const first = new Date(a.createdAt || a.endedAt || 0).getTime();
    const second = new Date(b.createdAt || b.endedAt || 0).getTime();
    return first - second;
  });
}
