import { useState } from 'react';
import { Headphones, Phone } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';

export default function Login() {
  const { name, setName, join, status } = useCall();
  return (
    <main className="login-screen">
      <section className="login-card">
        <div className="brand-mark"><Headphones size={28}/></div>
        <div className="wordmark">wave<span>.</span></div>
        <p className="muted">Voice calls, made simple.</p>
        <label className="field-label" htmlFor="username">Your username</label>
        <input id="username" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} placeholder="e.g. priyank" maxLength={24}/>
        <button className="primary full" onClick={join}>Continue <Phone size={17}/></button>
        <p className="tiny-note">Open this app in two browser tabs and sign in with different usernames to test a call.</p>
        <p className="status-line">{status}</p>
      </section>
    </main>
  );
}
