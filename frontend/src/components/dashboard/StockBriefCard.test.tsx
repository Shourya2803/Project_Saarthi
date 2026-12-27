import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StockBriefCard } from '@/components/dashboard/StockBriefCard';
import type { BriefStockCard } from '@/types';

const availableCriticalStock: BriefStockCard = {
  symbol: 'ALPHAENG',
  name: 'Alpha Engineering Ltd',
  sector: 'Capital Goods',
  status: 'AVAILABLE',
  statusMessage: null,
  historyCount: 21,
  requiredHistoryCount: 21,
  unavailableMetrics: [],
  highestSeverity: 'CRITICAL',
  summarySentence: 'ALPHAENG closed at ₹1,260.50, up 5.04%, on 2.3 times its 20-day average volume.',
  metrics: {
    close: 1260.5,
    previousClose: 1200.0,
    previousCloseDate: '2026-12-16',
    dailyChangePercent: 5.04,
    volume: 420000,
    averagePrevious20DayVolume: 180000,
    volumeRatio: 2.33,
    previous20DayHigh: 1240.0,
    previous20DayLow: 1150.0,
  },
  flags: [
    {
      type: 'LARGE_MOVE',
      severity: 'CRITICAL',
      message: 'ALPHAENG gained 5.0% compared with its previous trading session.',
    },
    {
      type: 'VOLUME_SPIKE',
      severity: 'CAUTION',
      message: 'ALPHAENG traded at 2.3x its average volume over the previous 20 trading sessions.',
    },
  ],
  observations: [
    'ALPHAENG gained 5.0% compared with its previous trading session.',
    'ALPHAENG traded at 2.3x its average volume over the previous 20 trading sessions.',
  ],
};

describe('StockBriefCard', () => {
  it('renders metrics, severity text label, and all factual observations', () => {
    render(<StockBriefCard stock={availableCriticalStock} />);

    expect(screen.getByText('ALPHAENG')).toBeInTheDocument();
    expect(screen.getByText('Alpha Engineering Ltd')).toBeInTheDocument();
    expect(screen.getByText('Capital Goods')).toBeInTheDocument();
    expect(screen.getAllByText('Critical').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('₹1,260.50')).toBeInTheDocument();
    expect(
      screen.getByText('ALPHAENG closed at ₹1,260.50, up 5.04%, on 2.3 times its 20-day average volume.')
    ).toBeInTheDocument();
    expect(screen.getByText('+5.04%')).toBeInTheDocument();
    expect(screen.getByText('2.33x')).toBeInTheDocument();
    expect(
      screen.getByText('ALPHAENG gained 5.0% compared with its previous trading session.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'ALPHAENG traded at 2.3x its average volume over the previous 20 trading sessions.'
      )
    ).toBeInTheDocument();
  });

  it('shows Not enough history and dashes instead of zeros for unavailable 20-day metrics', () => {
    const insufficient: BriefStockCard = {
      symbol: 'HORIZONAUTO',
      name: 'Horizon Auto Ltd',
      sector: 'Auto',
      status: 'INSUFFICIENT_HISTORY',
      statusMessage:
        'Not enough history (15 of 21 required sessions available). 20-day metrics and dependent flags are unavailable.',
      historyCount: 15,
      requiredHistoryCount: 21,
      unavailableMetrics: [
        'averagePrevious20DayVolume',
        'volumeRatio',
        'previous20DayHigh',
        'previous20DayLow',
      ],
      highestSeverity: 'NONE',
      summarySentence: 'HORIZONAUTO closed at ₹450.25, up 0.50%. Not enough history for 20-day metrics or flags.',
      metrics: {
        close: 450.25,
        previousClose: 448.0,
        previousCloseDate: '2026-12-16',
        dailyChangePercent: 0.5,
        volume: 120000,
        averagePrevious20DayVolume: null,
        volumeRatio: null,
        previous20DayHigh: null,
        previous20DayLow: null,
      },
      flags: [],
      observations: [],
    };

    render(<StockBriefCard stock={insufficient} />);

    expect(screen.getByText('Not enough history')).toBeInTheDocument();
    expect(screen.getByText(/15 of 21 required sessions/)).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(4);
  });
});
