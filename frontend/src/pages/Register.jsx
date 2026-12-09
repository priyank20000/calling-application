import { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, UserPlus, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Input, Field, PasswordInput } from '@/components/ui/input.jsx';
import { AuthShell, AuthAlert } from '@/components/AuthShell.jsx';
import { cn } from '@/lib/utils';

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

  const pwWrap = (hasError) =>
    cn(
      'flex h-11 items-center rounded-[var(--radius-sm)] border border-line bg-surface-1 pl-10 pr-2 transition-colors focus-within:border-accent-500/70 focus-within:ring-4 focus-within:ring-accent-500/10',
      hasError && 'border-danger'
    );

  return (
    <AuthShell title="Create account" subtitle="Join wave and start calling in seconds.">
      <div className="mt-6 space-y-4">
        {error && <AuthAlert>{error}</AuthAlert>}
        {success && <AuthAlert tone="success">{success}</AuthAlert>}
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field label="Full name" error={fieldErrors.fullName} icon={User}>
            <Input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              className={cn('pl-10', fieldErrors.fullName && 'border-danger')}
            />
          </Field>
          <Field label="Email address" error={fieldErrors.email} icon={Mail}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className={cn('pl-10', fieldErrors.email && 'border-danger')}
            />
          </Field>
          <Field label="Password" error={fieldErrors.password} icon={Lock}>
            <div className={pwWrap(fieldErrors.password)}>
              <PasswordInput
                show={showPassword}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-full text-ink-3 transition-colors hover:text-ink-1"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>
          <Field label="Confirm password" error={fieldErrors.confirmPassword} icon={Lock}>
            <div className={pwWrap(fieldErrors.confirmPassword)}>
              <PasswordInput
                show={showPassword}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
              />
            </div>
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? <Spinner /> : <UserPlus size={17} />}
            {loading ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
      </div>
      <div className="mt-6 flex items-center justify-center gap-2 border-t border-line pt-5 text-[13.5px] text-ink-2">
        <span>Already have an account?</span>
        <button
          className="inline-flex items-center gap-1.5 font-semibold text-accent-600 transition-colors hover:text-accent-500 dark:text-accent-300"
          onClick={goLogin}
        >
          <ArrowLeft size={14} /> Log in
        </button>
      </div>
    </AuthShell>
  );
}

function Spinner() {
  return <span className="h-4 w-4 animate-[spin_0.7s_linear_infinite] rounded-full border-2 border-white/30 border-t-white" />;
}
