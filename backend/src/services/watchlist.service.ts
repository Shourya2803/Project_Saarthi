import type { InstrumentRepository } from '../repositories/instrument.repository';
import type { WatchlistRepository } from '../repositories/watchlist.repository';
import type { WatchlistItemDto, WatchlistRecord } from '../types/domain';
import { ConflictError, NotFoundError } from '../utils/errors';

function toWatchlistDto(record: WatchlistRecord): WatchlistItemDto {
  return {
    symbol: record.instrument.symbol,
    name: record.instrument.name,
    sector: record.instrument.sector,
    addedAt: record.createdAt.toISOString(),
  };
}

export class WatchlistService {
  constructor(
    private readonly watchlistRepository: WatchlistRepository,
    private readonly instrumentRepository: InstrumentRepository
  ) {}

  async getWatchlist(): Promise<WatchlistItemDto[]> {
    const records = await this.watchlistRepository.findAll();
    return records.map(toWatchlistDto);
  }

  async addToWatchlist(symbol: string): Promise<WatchlistItemDto> {
    const normalizedSymbol = symbol.trim().toUpperCase();
    const result = await this.watchlistRepository.addBySymbol(normalizedSymbol);

    if (result.status === 'not_found') {
      throw new NotFoundError(`Instrument '${normalizedSymbol}' does not exist.`);
    }

    if (result.status === 'conflict') {
      throw new ConflictError(`Instrument '${normalizedSymbol}' is already in the watchlist.`);
    }

    return toWatchlistDto(result.record);
  }

  async removeFromWatchlist(symbol: string): Promise<void> {
    const normalizedSymbol = symbol.trim().toUpperCase();
    const removed = await this.watchlistRepository.removeBySymbol(normalizedSymbol);
    if (!removed) {
      throw new NotFoundError(`Instrument '${normalizedSymbol}' is not in the watchlist.`);
    }
  }
}
