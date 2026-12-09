import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';

export function Switch({ checked, onCheckedChange, className }) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full border border-line bg-surface-3 outline-none transition-colors',
        'data-[state=checked]:border-accent-500 data-[state=checked]:bg-accent-500',
        'focus-visible:ring-2 focus-visible:ring-accent-500/60',
        className
      )}
    >
      <SwitchPrimitive.Thumb className="block h-4 w-4 translate-x-1 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
    </SwitchPrimitive.Root>
  );
}

export function Popover({ trigger, children, open, onOpenChange, align = 'end' }) {
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={align}
          sideOffset={8}
          className="z-50 w-64 rounded-[var(--radius-md)] border border-line bg-surface-1 p-4 shadow-[var(--shadow-pop)] data-[state=open]:animate-[pop-in_0.25s_var(--ease-out-soft)]"
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
