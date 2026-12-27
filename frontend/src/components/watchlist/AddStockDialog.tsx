'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StockSearch } from '@/components/watchlist/StockSearch';
import type { Instrument } from '@/types';

interface AddStockDialogProps {
  isOpen: boolean;
  instruments: Instrument[];
  watchlistSymbols: Set<string>;
  addingSymbol: string | null;
  onAdd: (symbol: string) => Promise<boolean>;
  onClose: () => void;
}

export function AddStockDialog({
  isOpen,
  instruments,
  watchlistSymbols,
  addingSymbol,
  onAdd,
  onClose,
}: AddStockDialogProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instruments;
    return instruments.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
    );
  }, [instruments, query]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-stock-dialog-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="add-stock-dialog-title"
              className="text-base font-semibold text-slate-900"
            >
              Add Stock to Watchlist
            </h2>
            <p className="text-xs text-slate-500">
              Select from available instruments in the imported dataset.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-5 py-3">
          <StockSearch
            value={query}
            onChange={setQuery}
            placeholder="Filter available stocks by symbol, name, or sector..."
          />
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {instruments.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No instruments are available in the database yet. Run the CSV importer first.
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No instruments matched &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((instrument) => {
                const alreadyAdded = watchlistSymbols.has(instrument.symbol);
                const isAdding = addingSymbol === instrument.symbol;
                return (
                  <li
                    key={instrument.symbol}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {instrument.symbol}
                        </span>
                        <Badge variant="sector">{instrument.sector}</Badge>
                      </div>
                      <p className="truncate text-xs text-slate-500">{instrument.name}</p>
                    </div>

                    {alreadyAdded ? (
                      <Badge variant="success">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Added
                      </Badge>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isAdding}
                        onClick={() => void onAdd(instrument.symbol)}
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
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
