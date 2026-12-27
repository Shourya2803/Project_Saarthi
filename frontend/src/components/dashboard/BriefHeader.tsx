'use client';

import { Calendar, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatDateLabel, formatTimestamp } from '@/lib/utils';

interface BriefHeaderProps {
  selectedDate: string;
  latestAvailableDate: string | null;
  availableDates: string[];
  generatedAt: string | null;
  isRefreshing: boolean;
  onDateChange: (date: string) => void;
  onRefresh: () => void;
}

export function BriefHeader({
  selectedDate,
  latestAvailableDate,
  availableDates,
  generatedAt,
  isRefreshing,
  onDateChange,
  onRefresh,
}: BriefHeaderProps) {
  const isShowingNonLatest =
    latestAvailableDate !== null &&
    selectedDate !== '' &&
    selectedDate !== latestAvailableDate;

  const minDate = availableDates.length > 0 ? availableDates[availableDates.length - 1] : undefined;

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span className="text-sm font-semibold text-slate-900">
            {selectedDate ? `Data as of ${formatDateLabel(selectedDate)}` : 'Latest Available Trading Date'}
          </span>
          {selectedDate ? (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
              {selectedDate}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-slate-500">
          {generatedAt
            ? `Last calculated at ${formatTimestamp(generatedAt)} · Deterministic rule engine`
            : 'Select a trading date to inspect your watchlist briefing.'}
          {isShowingNonLatest && latestAvailableDate ? (
            <>
              {' · '}
              <button
                type="button"
                onClick={() => onDateChange(latestAvailableDate)}
                className="font-medium text-sky-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                Jump to latest ({latestAvailableDate})
              </button>
            </>
          ) : null}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="brief-date-input" className="sr-only">
          Brief date
        </label>
        <input
          id="brief-date-input"
          type="date"
          value={selectedDate}
          min={minDate}
          max={latestAvailableDate ?? undefined}
          onChange={(e) => {
            if (e.target.value) {
              onDateChange(e.target.value);
            }
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 shadow-xs focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
        />

        {availableDates.length > 0 ? (
          <>
            <label htmlFor="trading-session-select" className="sr-only">
              Available trading sessions
            </label>
            <select
              id="trading-session-select"
              value={availableDates.includes(selectedDate) ? selectedDate : ''}
              onChange={(e) => {
                if (e.target.value) {
                  onDateChange(e.target.value);
                }
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 shadow-xs focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
            >
              <option value="" disabled>
                Trading sessions
              </option>
              {availableDates.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </>
        ) : null}

        <Button
          variant="secondary"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh morning brief"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isRefreshing ? 'Refreshing' : 'Refresh'}
        </Button>
      </div>
    </div>
  );
}
