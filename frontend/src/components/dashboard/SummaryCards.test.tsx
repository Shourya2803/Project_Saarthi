import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SummaryCards } from '@/components/dashboard/SummaryCards';

describe('SummaryCards', () => {
  it('displays exact API summary counts', () => {
    render(
      <SummaryCards
        summary={{
          totalStocks: 8,
          critical: 1,
          caution: 3,
          info: 2,
          noFlag: 2,
        }}
      />
    );

    expect(screen.getByText('Watchlist Stocks')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('Critical Alerts')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Caution Alerts')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Info Alerts')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});
