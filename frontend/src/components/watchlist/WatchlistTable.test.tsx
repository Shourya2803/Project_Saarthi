import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WatchlistTable } from '@/components/watchlist/WatchlistTable';

describe('WatchlistTable', () => {
  it('renders empty state when watchlist is empty', async () => {
    const user = userEvent.setup();
    const onOpenAddDialog = vi.fn();

    render(
      <WatchlistTable
        items={[]}
        removingSymbol={null}
        onRemove={vi.fn()}
        onOpenAddDialog={onOpenAddDialog}
      />
    );

    expect(screen.getByText('Your watchlist is empty')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add Stock' }));
    expect(onOpenAddDialog).toHaveBeenCalledTimes(1);
  });

  it('calls onRemove with stock symbol when remove button is clicked', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(
      <WatchlistTable
        items={[
          {
            symbol: 'CORALBANK',
            name: 'Coral Bank Ltd',
            sector: 'Banking',
            addedAt: '2026-12-17T09:00:00.000Z',
          },
        ]}
        removingSymbol={null}
        onRemove={onRemove}
      />
    );

    expect(screen.getByText('CORALBANK')).toBeInTheDocument();
    expect(screen.getByText('Coral Bank Ltd')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove CORALBANK from watchlist' }));
    expect(onRemove).toHaveBeenCalledWith('CORALBANK');
  });
});
