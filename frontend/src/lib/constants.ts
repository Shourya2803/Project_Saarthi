import type { FlagSeverity, HighestSeverity } from '@/types';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api'
).replace(/\/+$/, '');

export const SEVERITY_META: Record<
  HighestSeverity,
  {
    label: string;
    shortLabel: string;
    borderAccent: string;
  }
> = {
  CRITICAL: {
    label: 'Critical',
    shortLabel: 'Critical',
    borderAccent: 'border-l-rose-600',
  },
  CAUTION: {
    label: 'Caution',
    shortLabel: 'Caution',
    borderAccent: 'border-l-amber-500',
  },
  INFO: {
    label: 'Info',
    shortLabel: 'Info',
    borderAccent: 'border-l-sky-600',
  },
  NONE: {
    label: 'No Flag',
    shortLabel: 'Normal',
    borderAccent: 'border-l-slate-300',
  },
};

export const FLAG_SEVERITY_ORDER: Record<FlagSeverity, number> = {
  CRITICAL: 3,
  CAUTION: 2,
  INFO: 1,
};

export const NAV_ITEMS = [
  {
    href: '/',
    label: 'Morning Brief',
    description: 'Daily rule-based summary',
  },
  {
    href: '/watchlist',
    label: 'Watchlist',
    description: 'Manage tracked stocks',
  },
] as const;
