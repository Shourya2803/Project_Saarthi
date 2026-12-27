'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, fetchBrief } from '@/lib/api';
import type { BriefData } from '@/types';

interface UseBriefResult {
  brief: BriefData | null;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => void;
}

export function useBrief(): UseBriefResult {
  const [brief, setBrief] = useState<BriefData | null>(null);
  const [selectedDate, setSelectedDateState] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const activeRequestRef = useRef<AbortController | null>(null);

  const setSelectedDate = useCallback((nextDate: string) => {
    // Clear previous date's brief immediately so stale data is never shown for the new date.
    setBrief(null);
    setError(null);
    setIsLoading(true);
    setSelectedDateState(nextDate);
  }, []);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    activeRequestRef.current?.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;

    let isCancelled = false;

    const load = async () => {
      try {
        setError(null);
        const data = await fetchBrief(selectedDate || undefined, controller.signal);
        if (isCancelled) {
          return;
        }
        setBrief(data);
        if (!selectedDate && data.date) {
          setSelectedDateState(data.date);
        }
      } catch (err) {
        if (isCancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : 'Unable to load the daily morning brief. Please try again.';
        setError(message);
        setBrief(null);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    void load();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [selectedDate, reloadToken]);

  return {
    brief,
    selectedDate,
    setSelectedDate,
    isLoading,
    isRefreshing,
    error,
    refresh,
  };
}
