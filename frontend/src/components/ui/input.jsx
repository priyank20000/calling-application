import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

const Input = forwardRef(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-11 w-full rounded-[var(--radius-sm)] border border-line bg-surface-1 px-3.5 text-[14.5px] text-ink-0 placeholder:text-ink-3 outline-none transition-colors',
        'focus:border-accent-500/70 focus:ring-4 focus:ring-accent-500/10',
        'disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
});

function Field({ label, error, icon: Icon, children }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-[12.5px] font-semibold tracking-wide text-ink-1">
          {label}
        </span>
      )}
      <div className="relative">
        {Icon && (
          <Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        )}
        {children}
      </div>
      {error && (
        <span className="mt-1.5 block animate-[fade-up_0.25s_var(--ease-out-soft)] text-xs text-danger">
          {error}
        </span>
      )}
    </label>
  );
}

function PasswordInput({ show, ...props }) {
  return (
    <input
      type={show ? 'text' : 'password'}
      className="h-full w-full bg-transparent text-[14.5px] text-ink-0 outline-none placeholder:text-ink-3"
      {...props}
    />
  );
}

export { Input, Field, PasswordInput };
