import { createContext, useContext, useEffect, useState } from 'react';
import { SERVER_URL } from '../services/socket.js';

const AuthContext = createContext(null);

async function api(path, body) {
  const res = await fetch(`${SERVER_URL}/api/auth/${path}`, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  // Check the existing session cookie when the app starts.
  useEffect(() => {
    let cancelled = false;
    api('me')
      .then(data => { if (!cancelled) setUser(data.user); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setInitializing(false); });
    return () => { cancelled = true; };
  }, []);

  async function register({ fullName, email, password }) {
    const data = await api('register', { fullName, email, password });
    setUser(data.user);
    return data.user;
  }

  async function login({ email, password }) {
    const data = await api('login', { email, password });
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    try { await api('logout', {}); } catch { /* clear locally regardless */ }
    setUser(null);
  }

  const value = { user, profile: user ? { display_name: user.fullName } : null, initializing, register, login, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
