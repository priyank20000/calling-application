import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'h-9 w-9 text-[11px]',
  md: 'h-11 w-11 text-[13px]',
  lg: 'h-14 w-14 text-base',
  xl: 'h-28 w-28 text-3xl',
  tiny: 'h-7 w-7 text-[9px]'
};

export function Avatar({ name = '?', size = 'md', status, className }) {
  return (
    <div className={cn('relative shrink-0', className)}>
      <div
        className={cn(
          'grid place-items-center rounded-full bg-gradient-to-br from-accent-400 to-sky-accent font-bold text-white select-none',
          SIZES[size]
        )}
      >
        {String(name || '?').slice(0, 2).toUpperCase()}
      </div>
      {status && (
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface-0 bg-success" />
      )}
    </div>
  );
}
