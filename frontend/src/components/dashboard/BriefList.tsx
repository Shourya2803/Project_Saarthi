import { Filter } from 'lucide-react';
import { StockBriefCard } from '@/components/dashboard/StockBriefCard';
import { EmptyState } from '@/components/ui/EmptyState';
import type { BriefStockCard } from '@/types';

interface BriefListProps {
  stocks: BriefStockCard[];
  isFiltered: boolean;
  onClearFilter?: () => void;
}

export function BriefList({ stocks, isFiltered, onClearFilter }: BriefListProps) {
  if (stocks.length === 0 && isFiltered) {
    return (
      <EmptyState
        icon={<Filter className="h-5 w-5" aria-hidden="true" />}
        title="No stocks match this filter"
        description="Try switching back to All to see every stock in your watchlist for the selected date."
        action={
          onClearFilter ? (
            <button
              type="button"
              onClick={onClearFilter}
              className="text-sm font-medium text-sky-700 hover:underline"
            >
              Show all stocks
            </button>
          ) : null
        }
      />
    );
  }

  return (
    <section aria-label="Stock morning brief cards" className="space-y-4">
      {stocks.map((stock) => (
        <StockBriefCard key={stock.symbol} stock={stock} />
      ))}
    </section>
  );
}
