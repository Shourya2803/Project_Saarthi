import type { PrismaClient } from '@prisma/client';
import type { WatchlistRecord } from '../types/domain';

export type AddBySymbolResult =
  | { status: 'added'; record: WatchlistRecord }
  | { status: 'conflict' }
  | { status: 'not_found' };

export interface WatchlistRepository {
  findAll(): Promise<WatchlistRecord[]>;
  findByInstrumentId(instrumentId: number): Promise<WatchlistRecord | null>;
  findBySymbol(symbol: string): Promise<WatchlistRecord | null>;
  add(instrumentId: number): Promise<WatchlistRecord>;
  addBySymbol(symbol: string): Promise<AddBySymbolResult>;
  removeBySymbol(symbol: string): Promise<boolean>;
}

interface AddBySymbolRow {
  inst_id: number;
  symbol: string;
  name: string;
  sector: string;
  wl_id: number | null;
  created_at: Date | null;
}

const watchlistInclude = {
  instrument: {
    select: {
      id: true,
      symbol: true,
      name: true,
      sector: true,
    },
  },
} as const;

export class PrismaWatchlistRepository implements WatchlistRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(): Promise<WatchlistRecord[]> {
    return this.prisma.watchlist.findMany({
      include: watchlistInclude,
      orderBy: { instrument: { symbol: 'asc' } },
    });
  }

  async findByInstrumentId(instrumentId: number): Promise<WatchlistRecord | null> {
    return this.prisma.watchlist.findUnique({
      where: { instrumentId },
      include: watchlistInclude,
    });
  }

  async findBySymbol(symbol: string): Promise<WatchlistRecord | null> {
    const normalized = symbol.trim().toUpperCase();
    return this.prisma.watchlist.findFirst({
      where: { instrument: { symbol: normalized } },
      include: watchlistInclude,
    });
  }

  async add(instrumentId: number): Promise<WatchlistRecord> {
    return this.prisma.watchlist.create({
      data: { instrumentId },
      include: watchlistInclude,
    });
  }

  async addBySymbol(symbol: string): Promise<AddBySymbolResult> {
    const normalized = symbol.trim().toUpperCase();
    const rows = await this.prisma.$queryRaw<AddBySymbolRow[]>`
      WITH inst AS (
        SELECT id, symbol, name, sector
        FROM instruments
        WHERE symbol = ${normalized}
      ),
      inserted AS (
        INSERT INTO watchlist (instrument_id)
        SELECT id FROM inst
        ON CONFLICT (instrument_id) DO NOTHING
        RETURNING id, instrument_id, created_at
      )
      SELECT
        inst.id AS inst_id,
        inst.symbol,
        inst.name,
        inst.sector,
        inserted.id AS wl_id,
        inserted.created_at
      FROM inst
      LEFT JOIN inserted ON inserted.instrument_id = inst.id
    `;

    const row = rows[0];
    if (!row) {
      return { status: 'not_found' };
    }

    if (row.wl_id === null || row.created_at === null) {
      return { status: 'conflict' };
    }

    return {
      status: 'added',
      record: {
        id: row.wl_id,
        instrumentId: row.inst_id,
        createdAt: row.created_at,
        instrument: {
          id: row.inst_id,
          symbol: row.symbol,
          name: row.name,
          sector: row.sector,
        },
      },
    };
  }

  async removeBySymbol(symbol: string): Promise<boolean> {
    const normalized = symbol.trim().toUpperCase();
    const deleted = await this.prisma.$queryRaw<Array<{ id: number }>>`
      DELETE FROM watchlist w
      USING instruments i
      WHERE w.instrument_id = i.id AND i.symbol = ${normalized}
      RETURNING w.id
    `;
    return deleted.length > 0;
  }
}
