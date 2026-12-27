import { Prisma, type PrismaClient } from '@prisma/client';
import type { PriceRecord } from '../types/domain';
import { dateToIsoString, isoDateToUtcDate } from '../utils/date.utils';

export interface PriceRepository {
  getLatestAvailableDate(): Promise<string | null>;
  getAvailableDates(): Promise<string[]>;
  /**
   * For each instrument ID, fetches up to `limitPerInstrument` trading records
   * with `date <= upToDate`, ordered strictly by `date DESC`.
   * Returns a map keyed by instrumentId.
   */
  getRecentPricesByInstrument(
    instrumentIds: number[],
    upToDate: string,
    limitPerInstrument: number
  ): Promise<Map<number, PriceRecord[]>>;
}

interface RawRankedPriceRow {
  instrument_id: number;
  date: Date;
  open: Prisma.Decimal | string;
  high: Prisma.Decimal | string;
  low: Prisma.Decimal | string;
  close: Prisma.Decimal | string;
  volume: bigint | number | string;
}

export class PrismaPriceRepository implements PriceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getLatestAvailableDate(): Promise<string | null> {
    const latest = await this.prisma.priceHistory.findFirst({
      orderBy: { date: 'desc' },
      select: { date: true },
    });
    return latest ? dateToIsoString(latest.date) : null;
  }

  async getAvailableDates(): Promise<string[]> {
    const rows = await this.prisma.priceHistory.findMany({
      distinct: ['date'],
      orderBy: { date: 'desc' },
      select: { date: true },
    });
    return rows.map((row) => dateToIsoString(row.date));
  }

  async getRecentPricesByInstrument(
    instrumentIds: number[],
    upToDate: string,
    limitPerInstrument: number
  ): Promise<Map<number, PriceRecord[]>> {
    const result = new Map<number, PriceRecord[]>();
    if (instrumentIds.length === 0) {
      return result;
    }

    const cutoff = isoDateToUtcDate(upToDate);

    // Single parameterized window query avoids N+1 round trips across watchlist items.
    const rows = await this.prisma.$queryRaw<RawRankedPriceRow[]>`
      SELECT instrument_id, date, open, high, low, close, volume
      FROM (
        SELECT
          instrument_id,
          date,
          open,
          high,
          low,
          close,
          volume,
          ROW_NUMBER() OVER (PARTITION BY instrument_id ORDER BY date DESC) AS rn
        FROM price_history
        WHERE instrument_id IN (${Prisma.join(instrumentIds)})
          AND date <= ${cutoff}::date
      ) ranked
      WHERE rn <= ${limitPerInstrument}
      ORDER BY instrument_id ASC, date DESC
    `;

    for (const id of instrumentIds) {
      result.set(id, []);
    }

    for (const row of rows) {
      const bucket = result.get(row.instrument_id) ?? [];
      bucket.push({
        instrumentId: row.instrument_id,
        date: dateToIsoString(row.date),
        open: row.open.toString(),
        high: row.high.toString(),
        low: row.low.toString(),
        close: row.close.toString(),
        volume: BigInt(row.volume),
      });
      result.set(row.instrument_id, bucket);
    }

    return result;
  }
}
