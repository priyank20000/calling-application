import { io } from 'socket.io-client';

export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

export function connectSocket() {
  return io(SERVER_URL);
}

export async function fetchCallHistory(username) {
  const res = await fetch(`${SERVER_URL}/api/calls/${encodeURIComponent(username)}`);
  return res.json();
}
