import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.985]',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--accent)] text-[var(--accent-ink)] hover:brightness-95 shadow-[var(--shadow-xs)]',
        secondary:
          'bg-[var(--surface-subtle)] text-[var(--ink-strong)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[color-mix(in_srgb,var(--surface-subtle)_80%,var(--accent)_10%)]',
        outline:
          'bg-transparent text-[var(--ink)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]',
        ghost:
          'bg-transparent text-[var(--ink)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)]',
        soft:
          'bg-[var(--accent-soft)] text-[var(--accent-strong)] hover:bg-[color-mix(in_srgb,var(--accent)_20%,transparent)]',
        danger:
          'bg-[var(--danger-soft)] text-[var(--danger)] border border-[color-mix(in_srgb,var(--danger)_25%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger)_18%,transparent)]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-3.5 text-sm',
        lg: 'h-10 px-5 text-sm font-semibold',
        icon: 'h-9 w-9 p-0',
        'icon-sm': 'h-7 w-7 p-0',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
