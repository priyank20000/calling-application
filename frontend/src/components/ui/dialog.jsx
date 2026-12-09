import { forwardRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = forwardRef(function DialogOverlay({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        'fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px]',
        'data-[state=open]:animate-[pop-in_0.25s_var(--ease-out-soft)]',
        className
      )}
      {...props}
    />
  );
});

const DialogContent = forwardRef(function DialogContent({ className, children, ...props }, ref) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'fixed left-1/2 top-1/2 z-50 flex max-h-[86dvh] w-[min(400px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface-1 shadow-[var(--shadow-pop)]',
          'data-[state=open]:animate-[pop-in_0.3s_var(--ease-out-soft)]',
          className
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-[var(--radius-xs)] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-0"
          aria-label="Close"
        >
          <X size={16} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});

function DialogHeader({ title, subtitle }) {
  return (
    <div className="border-b border-line px-5 py-4">
      <DialogPrimitive.Title className="font-display text-[15px] font-bold text-ink-0">
        {title}
      </DialogPrimitive.Title>
      {subtitle && (
        <DialogPrimitive.Description className="mt-0.5 text-xs text-ink-2">
          {subtitle}
        </DialogPrimitive.Description>
      )}
    </div>
  );
}

export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogHeader };
