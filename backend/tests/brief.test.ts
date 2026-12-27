import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { InstrumentRecord, PriceRecord } from '../src/types/domain';
import {
  InMemoryInstrumentRepository,
  InMemoryPriceRepository,
  InMemoryWatchlistRepository,
} from './helpers/inMemoryRepos';

const INSTRUMENTS: InstrumentRecord[] = [
  { id: 1, symbol: 'ALPHA', name: 'Alpha Engineering Ltd', sector: 'Capital Goods' },
  { id: 2, symbol: 'BETA', name: 'Beta Pharma Ltd', sector: 'Pharma' },
];

function createTestSeries(): PriceRecord[] {
  const prices: PriceRecord[] = [];
  const start = new Date('2026-12-17T00:00:00.000Z');
  for (let i = 0; i < 21; i++) {
    const dt = new Date(start);
    dt.setUTCDate(start.getUTCDate() - i);
    const iso = dt.toISOString().slice(0, 10);
    // ALPHA jumps +6% on 2026-12-17 from 100 to 106 with 2.5x volume
    prices.push({
      instrumentId: 1,
      date: iso,
      open: i === 0 ? '101.00' : '100.00',
      high: i === 0 ? '107.00' : '102.00',
      low: i === 0 ? '100.50' : '99.00',
      close: i === 0 ? '106.00' : '100.00',
      volume: BigInt(i === 0 ? 2500 : 1000),
    });
  }
  // BETA only has 5 records -> insufficient history
  for (let i = 0; i < 5; i++) {
    const dt = new Date(start);
    dt.setUTCDate(start.getUTCDate() - i);
    const iso = dt.toISOString().slice(0, 10);
    prices.push({
      instrumentId: 2,
      date: iso,
      open: '200.00',
      high: '202.00',
      low: '198.00',
      close: (200 + i).toFixed(2),
      volume: BigInt(500),
    });
  }
  return prices;
}

describe('GET /api/brief', () => {
  const buildApp = async () => {
    const instrumentRepository = new InMemoryInstrumentRepository(INSTRUMENTS);
    const watchlistRepository = new InMemoryWatchlistRepository(INSTRUMENTS);
    const priceRepository = new InMemoryPriceRepository(createTestSeries());
    await watchlistRepository.add(1);
    await watchlistRepository.add(2);
    return createApp({ instrumentRepository, watchlistRepository, priceRepository });
  };

  it('returns calculated brief using latest available date when no date query is supplied', async () => {
    const app = await buildApp();
    const res = await request(app).get('/api/brief');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.date).toBe('2026-12-17');
    expect(res.body.data.summary).toEqual({
      totalStocks: 2,
      critical: 1,
      caution: 0,
      info: 0,
      noFlag: 1,
    });
    expect(res.body.data.stocks[0].symbol).toBe('ALPHA');
    expect(res.body.data.stocks[0].highestSeverity).toBe('CRITICAL');
    expect(res.body.data.stocks[0].flags.map((f: { type: string }) => f.type)).toEqual([
      'LARGE_MOVE',
      'VOLUME_SPIKE',
      'NEW_20_DAY_HIGH',
    ]);
    expect(res.body.data.stocks[1].symbol).toBe('BETA');
    expect(res.body.data.stocks[1].status).toBe('INSUFFICIENT_HISTORY');
    expect(res.body.data.stocks[1].metrics.volumeRatio).toBeNull();
  });

  it('returns NO_DATA_FOR_DATE when requesting a valid date without records', async () => {
    const app = await buildApp();
    const res = await request(app).get('/api/brief?date=2025-01-01');

    expect(res.status).toBe(200);
    expect(res.body.data.date).toBe('2025-01-01');
    expect(res.body.data.stocks[0].status).toBe('NO_DATA_FOR_DATE');
    expect(res.body.data.stocks[0].metrics.close).toBeNull();
  });

  it('rejects malformed or impossible dates with 400', async () => {
    const app = await buildApp();

    const invalidFormat = await request(app).get('/api/brief?date=17-12-2026');
    expect(invalidFormat.status).toBe(400);
    expect(invalidFormat.body.success).toBe(false);

    const impossibleDate = await request(app).get('/api/brief?date=2026-13-01');
    expect(impossibleDate.status).toBe(400);
    expect(impossibleDate.body.success).toBe(false);
  });

  it('returns empty stocks array when watchlist is empty', async () => {
    const app = createApp({
      instrumentRepository: new InMemoryInstrumentRepository(INSTRUMENTS),
      watchlistRepository: new InMemoryWatchlistRepository(INSTRUMENTS),
      priceRepository: new InMemoryPriceRepository(createTestSeries()),
    });

    const res = await request(app).get('/api/brief');
    expect(res.status).toBe(200);
    expect(res.body.data.stocks).toEqual([]);
    expect(res.body.data.summary.totalStocks).toBe(0);
  });
});
