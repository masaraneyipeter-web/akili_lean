import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded px-1.5 py-px text-[11px] font-medium leading-4 whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-2 text-muted border border-border',
        primary: 'bg-primary-soft text-primary-soft-fg',
        ai: 'bg-ai-soft text-ai border border-ai-border',
        good: 'bg-good-soft text-good',
        warn: 'bg-warn-soft text-warn',
        serious: 'bg-serious-soft text-serious',
        critical: 'bg-critical-soft text-critical',
        info: 'bg-info-soft text-info',
        note: 'bg-note-soft text-note border border-note-border',
        outline: 'border border-border text-muted',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
