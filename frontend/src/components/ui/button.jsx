import { forwardRef } from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold text-sm transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-accent-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0 disabled:opacity-45 disabled:pointer-events-none active:scale-[0.98]',
  {
    variants: {
      variant: {
        primary:
          'bg-accent-600 text-white hover:bg-accent-500 shadow-[0_4px_14px_rgba(13,148,136,0.25)] dark:text-[#04201d]',
        secondary:
          'bg-surface-2 text-ink-0 border border-line hover:bg-surface-3',
        ghost: 'text-ink-2 hover:text-ink-0 hover:bg-surface-2',
        danger: 'bg-danger text-white hover:brightness-110',
        success: 'bg-success text-white hover:brightness-110'
      },
      size: {
        sm: 'h-9 px-3.5 rounded-[var(--radius-xs)]',
        md: 'h-11 px-5 rounded-[var(--radius-sm)]',
        lg: 'h-12 px-6 rounded-[var(--radius-sm)] text-[15px]',
        icon: 'h-9 w-9 rounded-[var(--radius-xs)]',
        round: 'rounded-full'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
);

const Button = forwardRef(function Button({ className, variant, size, ...props }, ref) {
  return <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});

export { Button, buttonVariants };
