import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, LogIn, ArrowRight, AlertCircle, Headphones } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login({ goRegister }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function validate() {
    const errs = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email address';
    if (!password) errs.password = 'Password is required';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      await login({ email: email.trim(), password });
    } catch (err) {
      setError(err.message || 'Could not sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark"><Headphones size={26} /></div>
          <div className="wordmark">wave<span>.</span></div>
        </div>

        <h1>Welcome back</h1>
        <p className="auth-sub">Sign in to start making crystal-clear voice calls.</p>

        {error && (
          <div className="auth-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} noValidate>
          <label className="auth-field">
            <span className="auth-label">Email address</span>
            <div className={`auth-input-wrap ${fieldErrors.email ? 'has-error' : ''}`}>
              <Mail size={17} className="auth-input-icon" />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            {fieldErrors.email && <span className="auth-field-error">{fieldErrors.email}</span>}
          </label>

          <label className="auth-field">
            <span className="auth-label">Password</span>
            <div className={`auth-input-wrap ${fieldErrors.password ? 'has-error' : ''}`}>
              <Lock size={17} className="auth-input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Your password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="auth-eye"
                onClick={() => setShowPassword(s => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {fieldErrors.password && <span className="auth-field-error">{fieldErrors.password}</span>}
          </label>

          <label className="auth-checkbox">
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
            <span>Remember me</span>
          </label>

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? <span className="auth-spinner" /> : <LogIn size={18} />}
            <span>{loading ? 'Signing in…' : 'Log in'}</span>
          </button>
        </form>

        <div className="auth-alt">
          <span>New here?</span>
          <button className="auth-link" onClick={goRegister}>
            Create an account <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
