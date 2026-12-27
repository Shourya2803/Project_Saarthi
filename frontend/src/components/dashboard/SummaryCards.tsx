import { AlertOctagon, AlertTriangle, Info, Layers } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { BriefSummary } from '@/types';

interface SummaryCardsProps {
  summary: BriefSummary;
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const cards = [
    {
      label: 'Watchlist Stocks',
      value: summary.totalStocks,
      description: 'Tracked instruments',
      icon: Layers,
      iconBg: 'bg-slate-100 text-slate-700',
      valueColor: 'text-slate-900',
    },
    {
      label: 'Critical Alerts',
      value: summary.critical,
      description: 'Daily move ≥ 5%',
      icon: AlertOctagon,
      iconBg: 'bg-rose-100 text-rose-700',
      valueColor: summary.critical > 0 ? 'text-rose-700' : 'text-slate-900',
    },
    {
      label: 'Caution Alerts',
      value: summary.caution,
      description: 'Move 2–5% or vol ≥ 2.0x',
      icon: AlertTriangle,
      iconBg: 'bg-amber-100 text-amber-700',
      valueColor: summary.caution > 0 ? 'text-amber-700' : 'text-slate-900',
    },
    {
      label: 'Info Alerts',
      value: summary.info,
      description: 'New 20-day high / low',
      icon: Info,
      iconBg: 'bg-sky-100 text-sky-700',
      valueColor: summary.info > 0 ? 'text-sky-700' : 'text-slate-900',
    },
  ];

  return (
    <section aria-label="Morning brief summary" className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {item.label}
                </p>
                <p className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${item.valueColor}`}>
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{item.description}</p>
              </div>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.iconBg}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
          </Card>
        );
      })}
    </section>
  );
}
