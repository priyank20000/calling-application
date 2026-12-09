export function initials(name = '?') {
  return name.slice(0, 2).toUpperCase();
}

export function formatTime(total) {
  const m = Math.floor(total / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
