import { useState } from 'react';
import { Headphones } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { CallProvider } from './context/CallContext.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Calls from './pages/Calls.jsx';

function LoadingScreen() {
  return (
    <div className="auth-loading">
      <div className="brand-mark lg"><Headphones size={34} /></div>
      <div className="wordmark">wave<span>.</span></div>
      <span className="auth-spinner lg" />
      <p className="auth-loading-text">Checking your session…</p>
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
    <AuthProvider>
      <CallProvider>
        <Screens />
      </CallProvider>
    </AuthProvider>
  );
}
