import { API_BASE_URL } from '@/lib/constants';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  BriefData,
  Instrument,
  WatchlistItem,
} from '@/types';

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
      cache: 'no-store',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the Morning Brief API. Make sure the backend server is running.'
    );
  }

  let payload: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  try {
    payload = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const code = payload && !payload.success ? payload.error.code : 'REQUEST_FAILED';
    const message =
      payload && !payload.success
        ? payload.error.message
        : `Request failed with status ${response.status}.`;
    throw new ApiError(response.status, code, message);
  }

  if (!payload || !payload.success) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Received an unexpected API response.');
  }

  return payload.data;
}

export function fetchInstruments(search?: string, signal?: AbortSignal): Promise<Instrument[]> {
  const query = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return request<Instrument[]>(`/instruments${query}`, { signal });
}

export function fetchWatchlist(signal?: AbortSignal): Promise<WatchlistItem[]> {
  return request<WatchlistItem[]>('/watchlist', { signal });
}

export function addStockToWatchlist(symbol: string): Promise<WatchlistItem> {
  return request<WatchlistItem>('/watchlist', {
    method: 'POST',
    body: JSON.stringify({ symbol }),
  });
}

export function removeStockFromWatchlist(symbol: string): Promise<{ symbol: string; removed: boolean }> {
  return request<{ symbol: string; removed: boolean }>(
    `/watchlist/${encodeURIComponent(symbol)}`,
    { method: 'DELETE' }
  );
}

export function fetchBrief(date?: string, signal?: AbortSignal): Promise<BriefData> {
  const query = date?.trim() ? `?date=${encodeURIComponent(date.trim())}` : '';
  return request<BriefData>(`/brief${query}`, { signal });
}
