import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant = 'critical' | 'caution' | 'info' | 'neutral' | 'success' | 'sector';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const badgeClasses: Record<BadgeVariant, string> = {
  critical: 'bg-rose-50 text-rose-800 border-rose-200',
  caution: 'bg-amber-50 text-amber-800 border-amber-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  sector: 'bg-slate-50 text-slate-600 border-slate-200',
};

export function Badge({ variant = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        badgeClasses[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
