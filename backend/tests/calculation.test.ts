import { describe, expect, it } from 'vitest';
import {
  REQUIRED_HISTORY_COUNT,
  buildBriefSummary,
  evaluateStockBrief,
  sortEvaluatedStockBriefs,
} from '../src/services/calculation.service';
import type { InstrumentRecord, PriceRecord } from '../src/types/domain';

function makeInstrument(symbol = 'ABC', name = 'Alpha Corp', sector = 'Tech', id = 1): InstrumentRecord {
  return { id, symbol, name, sector };
}

/**
 * Generates descending price records ending on `briefDate`.
 * index 0 is `briefDate`, index 1..N are strictly prior trading days (skips weekends).
 */
function buildSeries(
  instrumentId: number,
  closesDesc: string[],
  volumesDesc?: (bigint | number)[],
  endDate = '2026-12-17'
): PriceRecord[] {
  const result: PriceRecord[] = [];
  const cursor = new Date(`${endDate}T00:00:00.000Z`);

  for (let i = 0; i < closesDesc.length; i++) {
    while (cursor.getUTCDay() === 0 || cursor.getUTCDay() === 6) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    const iso = cursor.toISOString().slice(0, 10);
    const close = closesDesc[i]!;
    const vol = BigInt(volumesDesc?.[i] ?? 1000);
    result.push({
      instrumentId,
      date: iso,
      open: close,
      high: close,
      low: close,
      close,
      volume: vol,
    });
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return result;
}

describe('calculation.service', () => {
  it('computes positive daily change and ignores prior calendar gaps', () => {
    const inst = makeInstrument('GAPCO');
    // Current close 101.50, immediate prior close 100.00 (+1.50%) — no flag
    const closes = ['101.50', ...Array.from({ length: 20 }, () => '100.00')];
    const records = buildSeries(inst.id, closes);
    // Simulate a missing trading day by shifting the prior record date back 5 days
    records[1]!.date = '2026-12-11';
    for (let i = 2; i < records.length; i++) {
      const dt = new Date('2026-12-11T00:00:00.000Z');
      dt.setUTCDate(dt.getUTCDate() - (i - 1));
      records[i]!.date = dt.toISOString().slice(0, 10);
    }

    const { card } = evaluateStockBrief(inst, '2026-12-17', records);
    expect(card.status).toBe('AVAILABLE');
    expect(card.metrics.close).toBe(101.5);
    expect(card.metrics.previousClose).toBe(100);
    expect(card.metrics.previousCloseDate).toBe('2026-12-11');
    expect(card.metrics.dailyChangePercent).toBe(1.5);
    // 101.5 > previous 20-day high of 100.00 => NEW_20_DAY_HIGH
    expect(card.flags.map((f) => f.type)).toEqual(['NEW_20_DAY_HIGH']);
  });

  it('computes negative daily change accurately', () => {
    const inst = makeInstrument('NEG');
    // Prior range 90..110, immediate prior close 100, current close 96.8 (-3.2%)
    const prior = ['100.00', '90.00', '110.00', ...Array.from({ length: 17 }, () => '100.00')];
    const records = buildSeries(inst.id, ['96.80', ...prior]);

    const { card } = evaluateStockBrief(inst, '2026-12-17', records);
    expect(card.metrics.dailyChangePercent).toBe(-3.2);
    expect(card.highestSeverity).toBe('CAUTION');
    expect(card.flags).toHaveLength(1);
    expect(card.flags[0]).toMatchObject({
      type: 'NOTABLE_MOVE',
      severity: 'CAUTION',
      message: 'NEG declined 3.2% compared with its previous trading session.',
    });
  });

  it('handles exact 2% movement threshold and just below 2%', () => {
    const inst = makeInstrument('THR2');
    const prior = ['100.00', '95.00', '105.00', ...Array.from({ length: 17 }, () => '100.00')];

    const exact = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['102.00', ...prior]));
    expect(exact.card.flags.some((f) => f.type === 'NOTABLE_MOVE')).toBe(true);
    expect(exact.card.highestSeverity).toBe('CAUTION');

    // Unrounded 1.999% MUST NOT round up to 2.0% and trigger NOTABLE_MOVE!
    const below = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['101.999', ...prior]));
    expect(below.card.flags.some((f) => f.type === 'NOTABLE_MOVE')).toBe(false);
    expect(below.card.highestSeverity).toBe('NONE');
  });

  it('handles exact 5% movement threshold and just below 5%', () => {
    const inst = makeInstrument('THR5');
    const prior = ['100.00', '90.00', '110.00', ...Array.from({ length: 17 }, () => '100.00')];

    const exact = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['105.00', ...prior]));
    expect(exact.card.flags.some((f) => f.type === 'LARGE_MOVE')).toBe(true);
    expect(exact.card.highestSeverity).toBe('CRITICAL');
    expect(exact.card.flags[0]?.message).toBe(
      'THR5 gained 5.0% compared with its previous trading session.'
    );

    const exactNeg = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['95.00', ...prior]));
    expect(exactNeg.card.flags.some((f) => f.type === 'LARGE_MOVE')).toBe(true);
    expect(exactNeg.card.highestSeverity).toBe('CRITICAL');

    // Unrounded 4.999% must be CAUTION (NOTABLE_MOVE), never CRITICAL
    const below = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['104.999', ...prior]));
    expect(below.card.flags.some((f) => f.type === 'LARGE_MOVE')).toBe(false);
    expect(below.card.flags.some((f) => f.type === 'NOTABLE_MOVE')).toBe(true);
    expect(below.card.highestSeverity).toBe('CAUTION');
  });

  it('calculates volume ratio excluding current session and flags exact 2.0x', () => {
    const inst = makeInstrument('VOLX');
    const prior = ['100.00', '95.00', '105.00', ...Array.from({ length: 17 }, () => '100.00')];
    const volumes = [2000, ...Array.from({ length: 20 }, () => 1000)];
    const exact = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['100.50', ...prior], volumes));

    expect(exact.card.metrics.averagePrevious20DayVolume).toBe(1000);
    expect(exact.card.metrics.volumeRatio).toBe(2);
    expect(exact.card.flags.map((f) => f.type)).toEqual(['VOLUME_SPIKE']);
    expect(exact.card.flags[0]?.message).toBe(
      'VOLX traded at 2.0x its average volume over the previous 20 trading sessions.'
    );

    const belowVols = [1999, ...Array.from({ length: 20 }, () => 1000)];
    const below = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['100.50', ...prior], belowVols));
    expect(below.card.flags.some((f) => f.type === 'VOLUME_SPIKE')).toBe(false);
  });

  it('detects new 20-day high, new 20-day low, and no breakout when equal', () => {
    const inst = makeInstrument('BRK');
    const prior = ['100.00', '90.00', '110.00', ...Array.from({ length: 17 }, () => '100.00')];

    const newHigh = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['110.01', ...prior]));
    expect(newHigh.card.metrics.previous20DayHigh).toBe(110);
    expect(newHigh.card.flags.some((f) => f.type === 'NEW_20_DAY_HIGH')).toBe(true);
    expect(newHigh.card.flags.some((f) => f.type === 'NEW_20_DAY_LOW')).toBe(false);

    const newLow = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['89.99', ...prior]));
    expect(newLow.card.metrics.previous20DayLow).toBe(90);
    expect(newLow.card.flags.some((f) => f.type === 'NEW_20_DAY_LOW')).toBe(true);
    expect(newLow.card.flags.some((f) => f.type === 'NEW_20_DAY_HIGH')).toBe(false);

    // Equal to previous high/low does NOT trigger new high/low flag (strict inequality)
    const equalHigh = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['110.00', ...prior]));
    expect(equalHigh.card.flags.some((f) => f.type === 'NEW_20_DAY_HIGH')).toBe(false);
  });

  it('handles insufficient history (< 21 total records) with no flags even on large moves', () => {
    const inst = makeInstrument('HORIZON');
    // Current close jumps +10% above immediate prior (110 vs 100), but only 15 sessions exist
    const closes = ['110.00', '100.00', ...Array.from({ length: 13 }, (_, i) => (99 - i).toFixed(2))];
    const records = buildSeries(inst.id, closes);

    const { card } = evaluateStockBrief(inst, '2026-12-17', records);
    expect(card.status).toBe('INSUFFICIENT_HISTORY');
    expect(card.statusMessage).toContain('Not enough history');
    expect(card.historyCount).toBe(15);
    expect(card.requiredHistoryCount).toBe(REQUIRED_HISTORY_COUNT);
    expect(card.metrics.close).toBe(110);
    expect(card.metrics.previousClose).toBe(100);
    expect(card.metrics.averagePrevious20DayVolume).toBeNull();
    expect(card.metrics.volumeRatio).toBeNull();
    expect(card.metrics.previous20DayHigh).toBeNull();
    expect(card.metrics.previous20DayLow).toBeNull();
    expect(card.unavailableMetrics).toEqual([
      'averagePrevious20DayVolume',
      'volumeRatio',
      'previous20DayHigh',
      'previous20DayLow',
    ]);
    expect(card.flags).toEqual([]);
    expect(card.highestSeverity).toBe('NONE');
    expect(card.summarySentence).toContain('₹110.00');
    expect(card.summarySentence).toContain('Not enough history');
  });

  it('builds deterministic plain-fact summary sentences with INR formatting', () => {
    const inst = makeInstrument('ALPHAENG');
    const prior = ['1368.91', '1300.00', '1385.55', ...Array.from({ length: 17 }, () => '1350.00')];
    const volumes = [468000, ...Array.from({ length: 20 }, () => 177126)];
    const { card } = evaluateStockBrief(
      inst,
      '2026-12-17',
      buildSeries(inst.id, ['1412.71', ...prior], volumes)
    );

    expect(card.summarySentence).toBe(
      'ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.'
    );
  });

  it('handles single record (missing previous trading record)', () => {
    const inst = makeInstrument('IPO');
    const records = buildSeries(inst.id, ['250.00']);

    const { card } = evaluateStockBrief(inst, '2026-12-17', records);
    expect(card.status).toBe('INSUFFICIENT_HISTORY');
    expect(card.metrics.close).toBe(250);
    expect(card.metrics.previousClose).toBeNull();
    expect(card.metrics.dailyChangePercent).toBeNull();
    expect(card.metrics.volumeRatio).toBeNull();
    expect(card.flags).toEqual([]);
  });

  it('handles missing current date record honestly', () => {
    const inst = makeInstrument('MISS');
    const records = buildSeries(inst.id, ['100.00'], undefined, '2026-12-16');

    const { card } = evaluateStockBrief(inst, '2026-12-17', records);
    expect(card.status).toBe('NO_DATA_FOR_DATE');
    expect(card.statusMessage).toBe('No data available for this date.');
    expect(card.metrics.close).toBeNull();
    expect(card.metrics.volume).toBeNull();
    expect(card.flags).toEqual([]);
    expect(card.highestSeverity).toBe('NONE');
  });

  it('handles zero previous 20-day average volume without dividing by zero', () => {
    const inst = makeInstrument('ZEROVOL');
    const prior = ['100.00', '95.00', '105.00', ...Array.from({ length: 17 }, () => '100.00')];
    const volumes = [500, ...Array.from({ length: 20 }, () => 0)];

    const { card } = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['100.00', ...prior], volumes));
    expect(card.metrics.averagePrevious20DayVolume).toBe(0);
    expect(card.metrics.volumeRatio).toBeNull();
    expect(card.unavailableMetrics).toContain('volumeRatio');
    expect(card.flags.some((f) => f.type === 'VOLUME_SPIKE')).toBe(false);
  });

  it('emits multiple flags on a single stock and reports highest severity', () => {
    const inst = makeInstrument('MULTI');
    const prior = ['100.00', '95.00', '102.00', ...Array.from({ length: 17 }, () => '100.00')];
    const volumes = [2500, ...Array.from({ length: 20 }, () => 1000)];
    const { card } = evaluateStockBrief(inst, '2026-12-17', buildSeries(inst.id, ['106.00', ...prior], volumes));

    expect(card.highestSeverity).toBe('CRITICAL');
    expect(card.flags.map((f) => f.type)).toEqual([
      'LARGE_MOVE',
      'VOLUME_SPIKE',
      'NEW_20_DAY_HIGH',
    ]);
    expect(card.observations).toHaveLength(3);
  });

  it('sorts by severity priority then unrounded abs daily change descending, unavailable last', () => {
    const basePrior = ['100.00', '90.00', '110.00', ...Array.from({ length: 17 }, () => '100.00')];
    const items = [
      evaluateStockBrief(makeInstrument('NONE_LOW', 'N1', 'T', 1), '2026-12-17', buildSeries(1, ['100.20', ...basePrior])),
      evaluateStockBrief(makeInstrument('NONE_NA', 'N2', 'T', 2), '2026-12-17', buildSeries(2, ['100.00'], undefined, '2026-12-16')),
      evaluateStockBrief(makeInstrument('INFO_ONLY', 'I1', 'T', 3), '2026-12-17', buildSeries(3, ['101.00', ...Array.from({ length: 20 }, () => '100.00')])),
      evaluateStockBrief(makeInstrument('CAUT_SMALL', 'C1', 'T', 4), '2026-12-17', buildSeries(4, ['102.50', ...basePrior])),
      evaluateStockBrief(makeInstrument('CAUT_BIG', 'C2', 'T', 5), '2026-12-17', buildSeries(5, ['96.00', ...basePrior])),
      evaluateStockBrief(makeInstrument('CRIT_SMALL', 'X1', 'T', 6), '2026-12-17', buildSeries(6, ['105.10', ...basePrior])),
      evaluateStockBrief(makeInstrument('CRIT_BIG', 'X2', 'T', 7), '2026-12-17', buildSeries(7, ['92.00', ...basePrior])),
    ];

    const sorted = sortEvaluatedStockBriefs(items);
    expect(sorted.map((s) => s.symbol)).toEqual([
      'CRIT_BIG',
      'CRIT_SMALL',
      'CAUT_BIG',
      'CAUT_SMALL',
      'INFO_ONLY',
      'NONE_LOW',
      'NONE_NA',
    ]);

    const summary = buildBriefSummary(sorted);
    expect(summary).toEqual({
      totalStocks: 7,
      critical: 2,
      caution: 2,
      info: 1,
      noFlag: 2,
    });
  });
});
