import { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, UserPlus, ArrowLeft, AlertCircle, CheckCircle2, Headphones } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register({ goLogin }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function validate() {
    const errs = {};
    if (!fullName || fullName.trim().length < 2) errs.fullName = 'Please enter your full name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email address';
    if (!password || password.length < 6) errs.password = 'Password must be at least 6 characters';
    if (password !== confirmPassword) errs.confirmPassword = 'Passwords do not match';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!validate()) return;
    setLoading(true);
    try {
      await register({ fullName: fullName.trim(), email: email.trim(), password });
      setSuccess('Account created! Taking you to the app…');
    } catch (err) {
      setError(err.message || 'Could not create your account. Please try again.');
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

        <h1>Create account</h1>
        <p className="auth-sub">Join wave and start calling in seconds.</p>

        {error && (
          <div className="auth-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="auth-alert success" role="status">
            <CheckCircle2 size={17} />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={onSubmit} noValidate>
          <label className="auth-field">
            <span className="auth-label">Full name</span>
            <div className={`auth-input-wrap ${fieldErrors.fullName ? 'has-error' : ''}`}>
              <User size={17} className="auth-input-icon" />
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
              />
            </div>
            {fieldErrors.fullName && <span className="auth-field-error">{fieldErrors.fullName}</span>}
          </label>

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
                placeholder="At least 6 characters"
                autoComplete="new-password"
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

          <label className="auth-field">
            <span className="auth-label">Confirm password</span>
            <div className={`auth-input-wrap ${fieldErrors.confirmPassword ? 'has-error' : ''}`}>
              <Lock size={17} className="auth-input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
              />
            </div>
            {fieldErrors.confirmPassword && <span className="auth-field-error">{fieldErrors.confirmPassword}</span>}
          </label>

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? <span className="auth-spinner" /> : <UserPlus size={18} />}
            <span>{loading ? 'Creating account…' : 'Create account'}</span>
          </button>
        </form>

        <div className="auth-alt">
          <span>Already have an account?</span>
          <button className="auth-link" onClick={goLogin}>
            Log in <ArrowLeft size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
