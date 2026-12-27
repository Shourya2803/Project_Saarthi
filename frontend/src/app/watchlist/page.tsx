'use client';

import { useMemo, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Toast } from '@/components/ui/Toast';
import { AddStockDialog } from '@/components/watchlist/AddStockDialog';
import { StockSearch } from '@/components/watchlist/StockSearch';
import { WatchlistTable } from '@/components/watchlist/WatchlistTable';
import { useWatchlist } from '@/hooks/useWatchlist';

export default function WatchlistPage() {
  const {
    watchlist,
    instruments,
    isLoading,
    error,
    addingSymbol,
    removingSymbol,
    feedback,
    clearFeedback,
    reload,
    addStock,
    removeStock,
  } = useWatchlist();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const watchlistSymbols = useMemo(
    () => new Set(watchlist.map((item) => item.symbol)),
    [watchlist]
  );

  const filteredInstruments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return instruments;
    return instruments.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
    );
  }, [instruments, searchQuery]);

  return (
    <DashboardLayout
      title="Watchlist"
      subtitle="Select the instruments included in your daily morning brief"
      headerActions={
        <Button onClick={() => setIsDialogOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Stock
        </Button>
      }
    >
      {feedback ? (
        <div className="mb-5">
          <Toast
            type={feedback.type}
            message={feedback.message}
            onDismiss={clearFeedback}
          />
        </div>
      ) : null}

      {isLoading ? (
        <div aria-busy="true" aria-label="Loading watchlist" className="space-y-4">
          <Card className="p-6">
            <Skeleton className="h-5 w-48" />
            <div className="mt-4 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          </Card>
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load watchlist"
          message={error}
          onRetry={reload}
        />
      ) : (
        <div className="space-y-8">
          <section aria-label="Current watchlist">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                Your Watchlist ({watchlist.length})
              </h2>
            </div>
            <WatchlistTable
              items={watchlist}
              removingSymbol={removingSymbol}
              onRemove={(symbol) => void removeStock(symbol)}
              onOpenAddDialog={() => setIsDialogOpen(true)}
            />
          </section>

          <section aria-label="Available instruments">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                  Available Instruments ({instruments.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Browse and add stocks imported from the company dataset.
                </p>
              </div>
              <div className="w-full sm:w-80">
                <StockSearch value={searchQuery} onChange={setSearchQuery} />
              </div>
            </div>

            {instruments.length === 0 ? (
              <Card className="p-8 text-center text-sm text-slate-500">
                No instruments found in the database. Run the Python CSV importer to load stock records.
              </Card>
            ) : filteredInstruments.length === 0 ? (
              <Card className="p-8 text-center text-sm text-slate-500">
                No instruments matched &ldquo;{searchQuery}&rdquo;.
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredInstruments.map((instrument) => {
                  const inWatchlist = watchlistSymbols.has(instrument.symbol);
                  const isAdding = addingSymbol === instrument.symbol;
                  return (
                    <Card
                      key={instrument.symbol}
                      className="flex items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {instrument.symbol}
                          </span>
                          <Badge variant="sector">{instrument.sector}</Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-600">
                          {instrument.name}
                        </p>
                      </div>

                      {inWatchlist ? (
                        <Badge variant="success">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Tracking
                        </Badge>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isAdding}
                          onClick={() => void addStock(instrument.symbol)}
                          aria-label={`Add ${instrument.symbol} to watchlist`}
                        >
                          {isAdding ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {isAdding ? 'Adding' : 'Add'}
                        </Button>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <AddStockDialog
        isOpen={isDialogOpen}
        instruments={instruments}
        watchlistSymbols={watchlistSymbols}
        addingSymbol={addingSymbol}
        onAdd={addStock}
        onClose={() => setIsDialogOpen(false)}
      />
    </DashboardLayout>
  );
}
