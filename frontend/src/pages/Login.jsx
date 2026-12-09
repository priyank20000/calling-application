import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, LogIn, ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Input, Field, PasswordInput } from '@/components/ui/input.jsx';
import { AuthShell, AuthAlert } from '@/components/AuthShell.jsx';
import { cn } from '@/lib/utils';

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

  const pwWrap = (hasError) =>
    cn(
      'flex h-11 items-center rounded-[var(--radius-sm)] border border-line bg-surface-1 pl-10 pr-2 transition-colors focus-within:border-accent-500/70 focus-within:ring-4 focus-within:ring-accent-500/10',
      hasError && 'border-danger'
    );

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to start making crystal-clear voice calls.">
      <div className="mt-6 space-y-4">
        {error && <AuthAlert>{error}</AuthAlert>}
        <form onSubmit={onSubmit} noValidate className="space-y-4">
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
                placeholder="Your password"
                autoComplete="current-password"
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
          <label className="flex cursor-pointer select-none items-center gap-2.5 text-[13px] text-ink-1">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-accent-600"
            />
            Remember me
          </label>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? <Spinner /> : <LogIn size={17} />}
            {loading ? 'Signing in…' : 'Log in'}
          </Button>
        </form>
      </div>
      <div className="mt-6 flex items-center justify-center gap-2 border-t border-line pt-5 text-[13.5px] text-ink-2">
        <span>New here?</span>
        <button
          className="inline-flex items-center gap-1.5 font-semibold text-accent-600 transition-colors hover:text-accent-500 dark:text-accent-300"
          onClick={goRegister}
        >
          Create an account <ArrowRight size={14} />
        </button>
      </div>
    </AuthShell>
  );
}

function Spinner() {
  return <span className="h-4 w-4 animate-[spin_0.7s_linear_infinite] rounded-full border-2 border-white/30 border-t-white" />;
}
