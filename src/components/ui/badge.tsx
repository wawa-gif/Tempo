import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--surface-subtle)] text-[var(--muted)] border border-[var(--border)]',
        accent: 'bg-[var(--accent-soft)] text-[var(--accent-strong)]',
        warning: 'bg-[var(--warning-soft)] text-[var(--warning)]',
        danger: 'bg-[var(--danger-soft)] text-[var(--danger)]',
        info: 'bg-[var(--info-soft)] text-[var(--info)]',
        success: 'bg-[var(--success-soft)] text-[var(--success)]',
        outline: 'border border-[var(--border-strong)] text-[var(--ink)] bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
