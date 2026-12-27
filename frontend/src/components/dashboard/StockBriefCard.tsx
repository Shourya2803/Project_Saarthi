import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Info,
  Minus,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SEVERITY_META } from '@/lib/constants';
import {
  cn,
  formatPrice,
  formatRatio,
  formatVolume,
  humanizeMetricName,
} from '@/lib/utils';
import type { BriefStockCard, FlagSeverity, HighestSeverity } from '@/types';

interface StockBriefCardProps {
  stock: BriefStockCard;
}

function severityBadgeVariant(severity: HighestSeverity | FlagSeverity): BadgeVariant {
  switch (severity) {
    case 'CRITICAL':
      return 'critical';
    case 'CAUTION':
      return 'caution';
    case 'INFO':
      return 'info';
    case 'NONE':
      return 'neutral';
  }
}

function SeverityIcon({ severity }: { severity: HighestSeverity | FlagSeverity }) {
  switch (severity) {
    case 'CRITICAL':
      return <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'CAUTION':
      return <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'INFO':
      return <Info className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'NONE':
      return <Minus className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function StockBriefCard({ stock }: StockBriefCardProps) {
  const { metrics, highestSeverity } = stock;
  const meta = SEVERITY_META[highestSeverity];

  const hasChange = metrics.dailyChangePercent !== null;
  const isPositive = hasChange && metrics.dailyChangePercent! > 0;
  const isNegative = hasChange && metrics.dailyChangePercent! < 0;

  return (
    <Card
      className={cn(
        'overflow-hidden border-l-4 transition-shadow hover:shadow-md',
        meta.borderAccent
      )}
    >
      <div className="p-5 sm:p-6">
        {/* Header row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-slate-900">
                {stock.symbol}
              </h2>
              <Badge variant="sector">{stock.sector}</Badge>
              <Badge variant={severityBadgeVariant(highestSeverity)}>
                <SeverityIcon severity={highestSeverity} />
                {meta.label}
              </Badge>
              {stock.status === 'INSUFFICIENT_HISTORY' ? (
                <Badge variant="caution">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Not enough history
                </Badge>
              ) : null}
              {stock.status === 'NO_DATA_FOR_DATE' ? (
                <Badge variant="neutral">No data for date</Badge>
              ) : null}
            </div>
            <p className="mt-1 truncate text-sm text-slate-600">{stock.name}</p>
          </div>

          <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-1">
            <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatPrice(metrics.close)}
            </p>
            {hasChange ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums',
                  isPositive && 'bg-emerald-50 text-emerald-700',
                  isNegative && 'bg-rose-50 text-rose-700',
                  !isPositive && !isNegative && 'bg-slate-100 text-slate-700'
                )}
              >
                {isPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : isNegative ? (
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isPositive ? '+' : ''}
                {metrics.dailyChangePercent!.toFixed(2)}%
              </span>
            ) : (
              <span className="text-xs text-slate-500">Daily change: —</span>
            )}
          </div>
        </div>

        {/* Status notice for missing date or incomplete history */}
        {stock.statusMessage ? (
          <div
            className={cn(
              'mt-4 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed',
              stock.status === 'NO_DATA_FOR_DATE'
                ? 'border-slate-200 bg-slate-50 text-slate-700'
                : 'border-amber-200 bg-amber-50/70 text-amber-900'
            )}
          >
            <p className="font-medium">{stock.statusMessage}</p>
            {stock.status === 'INSUFFICIENT_HISTORY' && stock.unavailableMetrics.length > 0 ? (
              <p className="mt-1 text-amber-800/90">
                Unavailable metrics:{' '}
                {stock.unavailableMetrics.map(humanizeMetricName).join(', ')}.
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Metrics grid */}
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Prev Close
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatPrice(metrics.previousClose)}
              {metrics.previousCloseDate ? (
                <span className="block text-[11px] font-normal text-slate-400">
                  {metrics.previousCloseDate}
                </span>
              ) : null}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Volume
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatVolume(metrics.volume)}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              20D Avg Vol
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatVolume(metrics.averagePrevious20DayVolume)}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Vol Ratio
            </dt>
            <dd
              className={cn(
                'mt-0.5 text-sm font-medium tabular-nums',
                metrics.volumeRatio !== null && metrics.volumeRatio >= 2
                  ? 'text-amber-700'
                  : 'text-slate-900'
              )}
            >
              {formatRatio(metrics.volumeRatio)}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Prev 20D High
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatPrice(metrics.previous20DayHigh)}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Prev 20D Low
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatPrice(metrics.previous20DayLow)}
            </dd>
          </div>
        </dl>

        {/* Plain-fact summary sentence */}
        {stock.summarySentence ? (
          <p className="mt-4 border-t border-slate-100 pt-3.5 text-sm leading-relaxed text-slate-800">
            {stock.summarySentence}
          </p>
        ) : null}

        {/* Factual observations */}
        {stock.flags.length > 0 ? (
          <div className={cn('mt-3 pt-3', stock.summarySentence ? 'border-t border-slate-100/80' : 'mt-4 border-t border-slate-100 pt-4')}>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Flags
            </h3>
            <ul className="space-y-1.5">
              {stock.flags.map((flag, idx) => (
                <li
                  key={`${flag.type}-${idx}`}
                  className="flex flex-wrap items-start gap-2 text-sm text-slate-700"
                >
                  <Badge variant={severityBadgeVariant(flag.severity)} className="mt-0.5">
                    {SEVERITY_META[flag.severity].shortLabel}
                  </Badge>
                  <span className="flex-1 leading-snug">{flag.message}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : stock.status === 'AVAILABLE' ? (
          <p className="mt-2 text-xs text-slate-500">
            No threshold flags triggered for this trading session.
          </p>
        ) : null}
      </div>
    </Card>
  );
}
