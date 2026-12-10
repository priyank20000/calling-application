import { io } from 'socket.io-client';

export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

export function connectSocket() {
  return io(SERVER_URL);
}

export async function fetchCallHistory(username) {
  const res = await fetch(`${SERVER_URL}/api/calls/${encodeURIComponent(username)}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not load call history');
  return res.json();
}

export async function fetchCallChat(callId) {
  const res = await fetch(`${SERVER_URL}/api/calls/all/chat/${encodeURIComponent(callId)}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not load chat');
  return res.json();
}

export async function fetchDmConversations() {
  const res = await fetch(`${SERVER_URL}/api/dm/conversations`, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not load conversations');
  return res.json();
}

export async function fetchDmThread(username) {
  const res = await fetch(`${SERVER_URL}/api/dm/thread/${encodeURIComponent(username)}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not load messages');
  return res.json();
}

export function detectDevice() {
  const ua = navigator.userAgent;
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && touch)) return 'tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function deviceLabel(device) {
  return device === 'mobile' ? 'Mobile' : device === 'tablet' ? 'Tablet' : 'Desktop';
}
