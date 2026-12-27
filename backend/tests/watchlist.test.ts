import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { InstrumentRecord } from '../src/types/domain';
import {
  InMemoryInstrumentRepository,
  InMemoryPriceRepository,
  InMemoryWatchlistRepository,
} from './helpers/inMemoryRepos';

const INSTRUMENTS: InstrumentRecord[] = [
  { id: 1, symbol: 'ALPHAENG', name: 'Alpha Engineering Ltd', sector: 'Capital Goods' },
  { id: 2, symbol: 'CORALBANK', name: 'Coral Bank Ltd', sector: 'Banking' },
];

describe('Instruments & Watchlist API', () => {
  const createTestApp = () =>
    createApp({
      instrumentRepository: new InMemoryInstrumentRepository(INSTRUMENTS),
      watchlistRepository: new InMemoryWatchlistRepository(INSTRUMENTS),
      priceRepository: new InMemoryPriceRepository([]),
    });

  it('serves health check', async () => {
    const app = createTestApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ok');
  });

  it('lists and searches instruments', async () => {
    const app = createTestApp();

    const all = await request(app).get('/api/instruments');
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.data[0]).toEqual({
      symbol: 'ALPHAENG',
      name: 'Alpha Engineering Ltd',
      sector: 'Capital Goods',
    });

    const filtered = await request(app).get('/api/instruments?search=coral');
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].symbol).toBe('CORALBANK');
  });

  it('adds, lists, prevents duplicates, and removes watchlist stocks', async () => {
    const app = createTestApp();

    const empty = await request(app).get('/api/watchlist');
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual([]);

    const added = await request(app).post('/api/watchlist').send({ symbol: 'alphaeng' });
    expect(added.status).toBe(201);
    expect(added.body.data.symbol).toBe('ALPHAENG');
    expect(added.body.data.addedAt).toBeDefined();

    const dup = await request(app).post('/api/watchlist').send({ symbol: 'ALPHAENG' });
    expect(dup.status).toBe(409);
    expect(dup.body.success).toBe(false);

    const missing = await request(app).post('/api/watchlist').send({ symbol: 'DOESNOTEXIST' });
    expect(missing.status).toBe(404);

    const badPayload = await request(app).post('/api/watchlist').send({ symbol: '' });
    expect(badPayload.status).toBe(400);

    const list = await request(app).get('/api/watchlist');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);

    const removed = await request(app).delete('/api/watchlist/ALPHAENG');
    expect(removed.status).toBe(200);
    expect(removed.body.data.removed).toBe(true);

    const removeAgain = await request(app).delete('/api/watchlist/ALPHAENG');
    expect(removeAgain.status).toBe(404);
  });

  it('returns 404 JSON envelope for unknown routes', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
