'use client';

import { Bookmark, Loader2, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import type { WatchlistItem } from '@/types';

interface WatchlistTableProps {
  items: WatchlistItem[];
  removingSymbol: string | null;
  onRemove: (symbol: string) => void;
  onOpenAddDialog?: () => void;
}

function formatAddedDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function WatchlistTable({
  items,
  removingSymbol,
  onRemove,
  onOpenAddDialog,
}: WatchlistTableProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
        title="Your watchlist is empty"
        description="Add stocks from the available instruments list to start generating daily morning briefs."
        action={
          onOpenAddDialog ? (
            <Button onClick={onOpenAddDialog}>Add Stock</Button>
          ) : null
        }
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th
                scope="col"
                className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Symbol
              </th>
              <th
                scope="col"
                className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Company Name
              </th>
              <th
                scope="col"
                className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Sector
              </th>
              <th
                scope="col"
                className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Added
              </th>
              <th
                scope="col"
                className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {items.map((item) => {
              const isRemoving = removingSymbol === item.symbol;
              return (
                <tr key={item.symbol} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-slate-900">
                    {item.symbol}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">{item.name}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <Badge variant="sector">{item.sector}</Badge>
                  </td>
                  <td className="px-5 py-3.5 text-xs whitespace-nowrap text-slate-500 tabular-nums">
                    {formatAddedDate(item.addedAt)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={removingSymbol !== null}
                      onClick={() => onRemove(item.symbol)}
                      aria-label={`Remove ${item.symbol} from watchlist`}
                    >
                      {isRemoving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isRemoving ? 'Removing' : 'Remove'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
