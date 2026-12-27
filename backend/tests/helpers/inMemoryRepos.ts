import type { InstrumentRepository } from '../../src/repositories/instrument.repository';
import type { PriceRepository } from '../../src/repositories/price.repository';
import type { AddBySymbolResult, WatchlistRepository } from '../../src/repositories/watchlist.repository';
import type { InstrumentRecord, PriceRecord, WatchlistRecord } from '../../src/types/domain';

export class InMemoryInstrumentRepository implements InstrumentRepository {
  constructor(private readonly instruments: InstrumentRecord[]) {}

  async findAll(search?: string): Promise<InstrumentRecord[]> {
    const q = search?.trim().toLowerCase();
    const filtered = q
      ? this.instruments.filter(
          (i) =>
            i.symbol.toLowerCase().includes(q) ||
            i.name.toLowerCase().includes(q) ||
            i.sector.toLowerCase().includes(q)
        )
      : this.instruments;
    return [...filtered].sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  async findBySymbol(symbol: string): Promise<InstrumentRecord | null> {
    const normalized = symbol.trim().toUpperCase();
    return this.instruments.find((i) => i.symbol === normalized) ?? null;
  }
}

export class InMemoryWatchlistRepository implements WatchlistRepository {
  private nextId = 1;
  private entries: WatchlistRecord[] = [];

  constructor(private readonly instruments: InstrumentRecord[]) {}

  async findAll(): Promise<WatchlistRecord[]> {
    return [...this.entries].sort((a, b) =>
      a.instrument.symbol.localeCompare(b.instrument.symbol)
    );
  }

  async findByInstrumentId(instrumentId: number): Promise<WatchlistRecord | null> {
    return this.entries.find((e) => e.instrumentId === instrumentId) ?? null;
  }

  async findBySymbol(symbol: string): Promise<WatchlistRecord | null> {
    const normalized = symbol.trim().toUpperCase();
    return this.entries.find((e) => e.instrument.symbol === normalized) ?? null;
  }

  async add(instrumentId: number): Promise<WatchlistRecord> {
    const instrument = this.instruments.find((i) => i.id === instrumentId);
    if (!instrument) {
      throw new Error(`Instrument id ${instrumentId} not found`);
    }
    const record: WatchlistRecord = {
      id: this.nextId++,
      instrumentId,
      createdAt: new Date('2026-12-17T08:00:00.000Z'),
      instrument,
    };
    this.entries.push(record);
    return record;
  }

  async addBySymbol(symbol: string): Promise<AddBySymbolResult> {
    const normalized = symbol.trim().toUpperCase();
    const instrument = this.instruments.find((i) => i.symbol === normalized);
    if (!instrument) {
      return { status: 'not_found' };
    }
    if (this.entries.some((e) => e.instrumentId === instrument.id)) {
      return { status: 'conflict' };
    }
    const record = await this.add(instrument.id);
    return { status: 'added', record };
  }

  async removeBySymbol(symbol: string): Promise<boolean> {
    const normalized = symbol.trim().toUpperCase();
    const index = this.entries.findIndex((e) => e.instrument.symbol === normalized);
    if (index === -1) {
      return false;
    }
    this.entries.splice(index, 1);
    return true;
  }
}

export class InMemoryPriceRepository implements PriceRepository {
  constructor(private readonly prices: PriceRecord[]) {}

  async getAvailableDates(): Promise<string[]> {
    const unique = new Set(this.prices.map((p) => p.date));
    return [...unique].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  }

  async getLatestAvailableDate(): Promise<string | null> {
    const dates = await this.getAvailableDates();
    return dates[0] ?? null;
  }

  async getRecentPricesByInstrument(
    instrumentIds: number[],
    upToDate: string,
    limitPerInstrument: number
  ): Promise<Map<number, PriceRecord[]>> {
    const map = new Map<number, PriceRecord[]>();
    for (const id of instrumentIds) {
      const records = this.prices
        .filter((p) => p.instrumentId === id && p.date <= upToDate)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .slice(0, limitPerInstrument);
      map.set(id, records);
    }
    return map;
  }
}
