'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  addStockToWatchlist,
  fetchInstruments,
  fetchWatchlist,
  removeStockFromWatchlist,
} from '@/lib/api';
import type { Instrument, WatchlistItem } from '@/types';

export interface WatchlistFeedback {
  type: 'success' | 'error';
  message: string;
}

interface UseWatchlistResult {
  watchlist: WatchlistItem[];
  instruments: Instrument[];
  isLoading: boolean;
  error: string | null;
  addingSymbol: string | null;
  removingSymbol: string | null;
  feedback: WatchlistFeedback | null;
  clearFeedback: () => void;
  reload: () => void;
  addStock: (symbol: string) => Promise<boolean>;
  removeStock: (symbol: string) => Promise<boolean>;
}

export function useWatchlist(): UseWatchlistResult {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [addingSymbol, setAddingSymbol] = useState<string | null>(null);
  const [removingSymbol, setRemovingSymbol] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<WatchlistFeedback | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const clearFeedback = useCallback(() => setFeedback(null), []);
  const reload = useCallback(() => {
    setIsLoading(true);
    setReloadToken((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const load = async () => {
      try {
        setError(null);
        const [watchlistData, instrumentData] = await Promise.all([
          fetchWatchlist(controller.signal),
          fetchInstruments(undefined, controller.signal),
        ]);
        if (cancelled) return;
        setWatchlist(watchlistData);
        setInstruments(instrumentData);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load watchlist and available instruments.'
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadToken]);

  const addStock = useCallback(
    async (symbol: string): Promise<boolean> => {
      const normalized = symbol.trim().toUpperCase();
      const instrument = instruments.find((item) => item.symbol === normalized);
      const optimisticItem: WatchlistItem | null = instrument
        ? {
            symbol: instrument.symbol,
            name: instrument.name,
            sector: instrument.sector,
            addedAt: new Date().toISOString(),
          }
        : null;

      setAddingSymbol(normalized);
      setFeedback(null);

      // Show the added item immediately and roll back only if the API rejects it.
      if (optimisticItem) {
        setWatchlist((prev) =>
          prev.some((item) => item.symbol === normalized)
            ? prev
            : [...prev, optimisticItem].sort((a, b) => a.symbol.localeCompare(b.symbol))
        );
      }

      try {
        const added = await addStockToWatchlist(normalized);
        setWatchlist((prev) => {
          const withoutCurrent = prev.filter((item) => item.symbol !== normalized);
          return [...withoutCurrent, added].sort((a, b) => a.symbol.localeCompare(b.symbol));
        });
        setFeedback({
          type: 'success',
          message: `${added.symbol} (${added.name}) added to your watchlist.`,
        });
        return true;
      } catch (err) {
        if (optimisticItem) {
          setWatchlist((prev) => prev.filter((item) => item.symbol !== normalized));
        }
        setFeedback({
          type: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : `Failed to add ${normalized} to your watchlist.`,
        });
        return false;
      } finally {
        setAddingSymbol((current) => (current === normalized ? null : current));
      }
    },
    [instruments]
  );

  const removeStock = useCallback(
    async (symbol: string): Promise<boolean> => {
      const normalized = symbol.trim().toUpperCase();
      const previousItem = watchlist.find((item) => item.symbol === normalized) ?? null;

      setRemovingSymbol(normalized);
      setFeedback(null);

      if (previousItem) {
        setWatchlist((prev) => prev.filter((item) => item.symbol !== normalized));
      }

      try {
        await removeStockFromWatchlist(normalized);
        setFeedback({
          type: 'success',
          message: `${normalized} removed from your watchlist.`,
        });
        return true;
      } catch (err) {
        if (previousItem) {
          setWatchlist((prev) =>
            prev.some((item) => item.symbol === normalized)
              ? prev
              : [...prev, previousItem].sort((a, b) => a.symbol.localeCompare(b.symbol))
          );
        }
        setFeedback({
          type: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : `Failed to remove ${normalized} from your watchlist.`,
        });
        return false;
      } finally {
        setRemovingSymbol((current) => (current === normalized ? null : current));
      }
    },
    [watchlist]
  );

  return {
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
  };
}
