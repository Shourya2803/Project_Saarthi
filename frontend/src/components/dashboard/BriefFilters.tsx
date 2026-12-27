'use client';

import type { BriefSummary, HighestSeverity } from '@/types';
import { cn } from '@/lib/utils';

export type SeverityFilter = 'ALL' | HighestSeverity;

interface BriefFiltersProps {
  activeFilter: SeverityFilter;
  summary: BriefSummary;
  onFilterChange: (filter: SeverityFilter) => void;
}

export function BriefFilters({ activeFilter, summary, onFilterChange }: BriefFiltersProps) {
  const options: Array<{ key: SeverityFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: summary.totalStocks },
    { key: 'CRITICAL', label: 'Critical', count: summary.critical },
    { key: 'CAUTION', label: 'Caution', count: summary.caution },
    { key: 'INFO', label: 'Info', count: summary.info },
    { key: 'NONE', label: 'No Flag', count: summary.noFlag },
  ];

  return (
    <div
      className="mb-4 flex flex-wrap items-center justify-between gap-3"
      role="region"
      aria-label="Filter briefing cards by severity"
    >
      <div className="flex flex-wrap items-center gap-2">
        {options.map((opt) => {
          const isActive = activeFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onFilterChange(opt.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500',
                isActive
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              )}
            >
              <span>{opt.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] tabular-nums',
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                )}
              >
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        Ordered by server severity priority, then absolute daily change
      </p>
    </div>
  );
}
