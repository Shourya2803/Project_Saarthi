'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BookmarkPlus, CalendarX } from 'lucide-react';
import { BriefFilters, type SeverityFilter } from '@/components/dashboard/BriefFilters';
import { BriefHeader } from '@/components/dashboard/BriefHeader';
import { BriefList } from '@/components/dashboard/BriefList';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useBrief } from '@/hooks/useBrief';

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading morning brief" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="mt-3 h-8 w-14" />
            <Skeleton className="mt-2 h-3 w-32" />
          </Card>
        ))}
      </div>
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="p-6">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
              </div>
              <div className="space-y-2 text-right">
                <Skeleton className="ml-auto h-7 w-24" />
                <Skeleton className="ml-auto h-4 w-16" />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, j) => (
                <Skeleton key={j} className="h-9 w-full" />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { brief, selectedDate, setSelectedDate, isLoading, isRefreshing, error, refresh } =
    useBrief();
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('ALL');

  const filteredStocks = useMemo(() => {
    if (!brief) return [];
    if (severityFilter === 'ALL') return brief.stocks;
    // Preserve backend-defined ordering without re-sorting on the client.
    return brief.stocks.filter((stock) => stock.highestSeverity === severityFilter);
  }, [brief, severityFilter]);

  const allMissingForDate =
    brief !== null &&
    brief.stocks.length > 0 &&
    brief.stocks.every((s) => s.status === 'NO_DATA_FOR_DATE');

  return (
    <DashboardLayout
      title="Morning Brief"
      subtitle="Factual, rule-based daily summary for your personal watchlist"
      headerActions={
        <Link
          href="/watchlist"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
          Manage Watchlist
        </Link>
      }
    >
      <BriefHeader
        selectedDate={selectedDate}
        latestAvailableDate={brief?.latestAvailableDate ?? null}
        availableDates={brief?.availableDates ?? []}
        generatedAt={brief?.generatedAt ?? null}
        isRefreshing={isRefreshing}
        onDateChange={(date) => {
          setSeverityFilter('ALL');
          setSelectedDate(date);
        }}
        onRefresh={refresh}
      />

      {isLoading ? (
        <DashboardSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load morning brief"
          message={error}
          onRetry={refresh}
        />
      ) : !brief || brief.summary.totalStocks === 0 ? (
        <EmptyState
          icon={<BookmarkPlus className="h-6 w-6" aria-hidden="true" />}
          title="No stocks in your watchlist yet"
          description="Add stocks to your personal watchlist to see daily closing moves, volume spikes, 20-day breakouts, and factual observations."
          action={
            <Link
              href="/watchlist"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              Go to Watchlist
            </Link>
          }
        />
      ) : (
        <>
          <SummaryCards summary={brief.summary} />

          {allMissingForDate ? (
            <EmptyState
              icon={<CalendarX className="h-6 w-6" aria-hidden="true" />}
              title={`No data available for ${brief.date ?? selectedDate}`}
              description="None of your watchlist stocks have trading records for the selected date. Markets may have been closed or data may not be imported for this date."
              action={
                brief.latestAvailableDate ? (
                  <Button
                    variant="secondary"
                    onClick={() => setSelectedDate(brief.latestAvailableDate!)}
                  >
                    View latest session ({brief.latestAvailableDate})
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <BriefFilters
                activeFilter={severityFilter}
                summary={brief.summary}
                onFilterChange={setSeverityFilter}
              />
              <BriefList
                stocks={filteredStocks}
                isFiltered={severityFilter !== 'ALL'}
                onClearFilter={() => setSeverityFilter('ALL')}
              />
            </>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
