import { AudioWaveform } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext.jsx';
import { Button } from '@/components/ui/button.jsx';

export function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[420px] animate-[fade-up_0.45s_var(--ease-out-soft)]">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-600 text-white shadow-[0_10px_30px_rgba(13,148,136,0.3)]">
            <AudioWaveform size={26} />
          </div>
          <span className="font-display text-2xl font-extrabold tracking-tight">wave</span>
        </div>
        <div className="rounded-[var(--radius-xl)] border border-line bg-surface-1 p-7 shadow-[var(--shadow-card)] sm:p-8">
          <h1 className="text-center font-display text-[22px] font-bold tracking-tight text-ink-0">{title}</h1>
          <p className="mt-1.5 text-center text-[13.5px] leading-relaxed text-ink-2">{subtitle}</p>
          {children}
        </div>
        <div className="mt-5 flex justify-center">
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}

export function AuthAlert({ tone = 'error', children }) {
  const isError = tone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-[var(--radius-xs)] border px-3.5 py-3 text-[13px] leading-relaxed animate-[pop-in_0.3s_var(--ease-out-soft)] ${
        isError
          ? 'border-danger/30 bg-danger-dim text-red-600 dark:text-red-400'
          : 'border-success/30 bg-success-dim text-emerald-600 dark:text-emerald-400'
      }`}
    >
      <span>{children}</span>
    </div>
  );
}

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle theme">
      {isDark ? '🌙' : '☀️'}
    </Button>
  );
}
