import { useState } from 'react';
import { AudioWaveform } from 'lucide-react';
import { ThemeProvider } from '@/context/ThemeContext.jsx';
import { AuthProvider, useAuth } from '@/context/AuthContext.jsx';
import { CallProvider } from '@/context/CallContext.jsx';
import Login from '@/pages/Login.jsx';
import Register from '@/pages/Register.jsx';
import Calls from '@/pages/Calls.jsx';

function LoadingScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-accent-600 text-white shadow-[0_10px_30px_rgba(13,148,136,0.3)]">
        <AudioWaveform size={30} />
      </div>
      <span className="font-display text-3xl font-extrabold tracking-tight">wave</span>
      <span className="mt-4 h-6 w-6 animate-[spin_0.7s_linear_infinite] rounded-full border-[3px] border-surface-3 border-t-accent-500" />
      <p className="text-[13px] text-ink-3">Checking your session…</p>
    </div>
  );
}

function Screens() {
  const { user, initializing } = useAuth();
  const [mode, setMode] = useState('login');

  if (initializing) return <LoadingScreen />;

  if (!user) {
    return mode === 'login'
      ? <Login goRegister={() => setMode('register')} />
      : <Register goLogin={() => setMode('login')} />;
  }

  return <Calls />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CallProvider>
          <Screens />
        </CallProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
