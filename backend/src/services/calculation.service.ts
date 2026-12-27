import Decimal from 'decimal.js';
import type {
  BriefFlag,
  BriefStockCard,
  BriefSummary,
  FlagSeverity,
  HighestSeverity,
  InstrumentRecord,
  PriceRecord,
} from '../types/domain';

/** Required number of strictly prior trading sessions for 20-day metrics. */
export const LOOKBACK_SESSIONS = 20;
/** Total records required for a complete brief card (current + 20 prior). */
export const REQUIRED_HISTORY_COUNT = LOOKBACK_SESSIONS + 1;

const LARGE_MOVE_THRESHOLD = new Decimal('5');
const NOTABLE_MOVE_THRESHOLD = new Decimal('2');
const VOLUME_SPIKE_THRESHOLD = new Decimal('2');
const HUNDRED = new Decimal('100');
const ZERO = new Decimal('0');
const LOOKBACK_DECIMAL = new Decimal(LOOKBACK_SESSIONS);

const SEVERITY_RANK: Record<HighestSeverity, number> = {
  CRITICAL: 3,
  CAUTION: 2,
  INFO: 1,
  NONE: 0,
};

interface EvaluatedStockResult {
  card: BriefStockCard;
  /** Unrounded absolute daily percentage change used strictly for deterministic sorting. */
  sortAbsDailyChange: Decimal | null;
}

function roundForDisplay(value: Decimal, decimalPlaces: number): number {
  return value.toDecimalPlaces(decimalPlaces, Decimal.ROUND_HALF_UP).toNumber();
}

function highestSeverityOf(flags: BriefFlag[]): HighestSeverity {
  if (flags.length === 0) {
    return 'NONE';
  }
  let best: FlagSeverity = flags[0]!.severity;
  for (const flag of flags) {
    if (SEVERITY_RANK[flag.severity] > SEVERITY_RANK[best]) {
      best = flag.severity;
    }
  }
  return best;
}

function formatInr(value: Decimal): string {
  const num = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)}`;
}

function formatSummarySentence(
  symbol: string,
  close: Decimal,
  dailyChangePercent: Decimal | null,
  volumeRatio: Decimal | null,
  hasFull20DayHistory: boolean
): string {
  const closeText = formatInr(close);
  let changeText = '';
  if (dailyChangePercent !== null) {
    if (dailyChangePercent.isZero()) {
      changeText = ', unchanged from the previous session';
    } else {
      const direction = dailyChangePercent.isNegative() ? 'down' : 'up';
      const magnitude = dailyChangePercent.abs().toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
      changeText = `, ${direction} ${magnitude}%`;
    }
  }

  if (!hasFull20DayHistory) {
    return `${symbol} closed at ${closeText}${changeText}. Not enough history for 20-day metrics or flags.`;
  }

  if (volumeRatio !== null) {
    const ratioText = volumeRatio.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
    return `${symbol} closed at ${closeText}${changeText}, on ${ratioText} times its 20-day average volume.`;
  }

  return `${symbol} closed at ${closeText}${changeText}.`;
}

function formatMoveMessage(symbol: string, dailyChangePercent: Decimal): string {
  const direction = dailyChangePercent.isNegative() ? 'declined' : 'gained';
  const magnitude = dailyChangePercent.abs().toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
  return `${symbol} ${direction} ${magnitude}% compared with its previous trading session.`;
}

function formatVolumeSpikeMessage(symbol: string, volumeRatio: Decimal): string {
  const ratioText = volumeRatio.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
  return `${symbol} traded at ${ratioText}x its average volume over the previous 20 trading sessions.`;
}

function formatNewHighMessage(symbol: string): string {
  return `${symbol} closed above its previous 20-day closing high.`;
}

function formatNewLowMessage(symbol: string): string {
  return `${symbol} closed below its previous 20-day closing low.`;
}

/**
 * Evaluates a single instrument for `briefDate` using pre-fetched historical
 * records sorted in descending date order (`date <= briefDate`).
 *
 * All threshold comparisons operate on unrounded Decimal values; rounding is
 * applied strictly for API display fields and generated sentence templates.
 */
export function evaluateStockBrief(
  instrument: InstrumentRecord,
  briefDate: string,
  recordsDesc: PriceRecord[]
): EvaluatedStockResult {
  const currentRecord = recordsDesc.find((record) => record.date === briefDate);

  if (!currentRecord) {
    return {
      card: {
        symbol: instrument.symbol,
        name: instrument.name,
        sector: instrument.sector,
        status: 'NO_DATA_FOR_DATE',
        statusMessage: 'No data available for this date.',
        historyCount: 0,
        requiredHistoryCount: REQUIRED_HISTORY_COUNT,
        unavailableMetrics: [
          'close',
          'previousClose',
          'dailyChangePercent',
          'volume',
          'averagePrevious20DayVolume',
          'volumeRatio',
          'previous20DayHigh',
          'previous20DayLow',
        ],
        highestSeverity: 'NONE',
        summarySentence: null,
        metrics: {
          close: null,
          previousClose: null,
          previousCloseDate: null,
          dailyChangePercent: null,
          volume: null,
          averagePrevious20DayVolume: null,
          volumeRatio: null,
          previous20DayHigh: null,
          previous20DayLow: null,
        },
        flags: [],
        observations: [],
      },
      sortAbsDailyChange: null,
    };
  }

  // Strictly prior records for this same stock, newest first.
  const priorRecords = recordsDesc
    .filter((record) => record.date < briefDate)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const currentClose = new Decimal(currentRecord.close);
  const currentVolume = new Decimal(currentRecord.volume.toString());
  const availableHistoryCount = 1 + priorRecords.length;

  const unavailableMetrics: string[] = [];
  const flags: BriefFlag[] = [];

  // Daily change depends only on the single previous available trading session.
  let previousClose: Decimal | null = null;
  let previousCloseDate: string | null = null;
  let dailyChangePercent: Decimal | null = null;

  const immediatePrior = priorRecords[0];
  if (immediatePrior) {
    const candidatePrevClose = new Decimal(immediatePrior.close);
    previousClose = candidatePrevClose;
    previousCloseDate = immediatePrior.date;
    if (candidatePrevClose.greaterThan(ZERO)) {
      dailyChangePercent = currentClose
        .minus(candidatePrevClose)
        .dividedBy(candidatePrevClose)
        .times(HUNDRED);
    } else {
      unavailableMetrics.push('dailyChangePercent');
    }
  } else {
    unavailableMetrics.push('previousClose', 'dailyChangePercent');
  }

  const hasFull20DayHistory = priorRecords.length >= LOOKBACK_SESSIONS;

  let avgPrev20Volume: Decimal | null = null;
  let volumeRatio: Decimal | null = null;
  let prev20High: Decimal | null = null;
  let prev20Low: Decimal | null = null;

  if (hasFull20DayHistory) {
    if (dailyChangePercent !== null) {
      const absChange = dailyChangePercent.abs();
      if (absChange.greaterThanOrEqualTo(LARGE_MOVE_THRESHOLD)) {
        flags.push({
          type: 'LARGE_MOVE',
          severity: 'CRITICAL',
          message: formatMoveMessage(instrument.symbol, dailyChangePercent),
        });
      } else if (absChange.greaterThanOrEqualTo(NOTABLE_MOVE_THRESHOLD)) {
        flags.push({
          type: 'NOTABLE_MOVE',
          severity: 'CAUTION',
          message: formatMoveMessage(instrument.symbol, dailyChangePercent),
        });
      }
    }

    const prev20 = priorRecords.slice(0, LOOKBACK_SESSIONS);

    let volumeSum = ZERO;
    let highClose = new Decimal(prev20[0]!.close);
    let lowClose = new Decimal(prev20[0]!.close);

    for (const record of prev20) {
      volumeSum = volumeSum.plus(new Decimal(record.volume.toString()));
      const closeVal = new Decimal(record.close);
      if (closeVal.greaterThan(highClose)) {
        highClose = closeVal;
      }
      if (closeVal.lessThan(lowClose)) {
        lowClose = closeVal;
      }
    }

    avgPrev20Volume = volumeSum.dividedBy(LOOKBACK_DECIMAL);
    prev20High = highClose;
    prev20Low = lowClose;

    if (avgPrev20Volume.greaterThan(ZERO)) {
      volumeRatio = currentVolume.dividedBy(avgPrev20Volume);
      if (volumeRatio.greaterThanOrEqualTo(VOLUME_SPIKE_THRESHOLD)) {
        flags.push({
          type: 'VOLUME_SPIKE',
          severity: 'CAUTION',
          message: formatVolumeSpikeMessage(instrument.symbol, volumeRatio),
        });
      }
    } else {
      unavailableMetrics.push('volumeRatio');
    }

    if (currentClose.greaterThan(prev20High)) {
      flags.push({
        type: 'NEW_20_DAY_HIGH',
        severity: 'INFO',
        message: formatNewHighMessage(instrument.symbol),
      });
    } else if (currentClose.lessThan(prev20Low)) {
      flags.push({
        type: 'NEW_20_DAY_LOW',
        severity: 'INFO',
        message: formatNewLowMessage(instrument.symbol),
      });
    }
  } else {
    unavailableMetrics.push(
      'averagePrevious20DayVolume',
      'volumeRatio',
      'previous20DayHigh',
      'previous20DayLow'
    );
  }

  const status = hasFull20DayHistory ? 'AVAILABLE' : 'INSUFFICIENT_HISTORY';
  const statusMessage = hasFull20DayHistory
    ? null
    : `Not enough history (${availableHistoryCount} of ${REQUIRED_HISTORY_COUNT} required sessions available). 20-day metrics and dependent flags are unavailable.`;

  const highestSeverity = highestSeverityOf(flags);
  const summarySentence = formatSummarySentence(
    instrument.symbol,
    currentClose,
    dailyChangePercent,
    volumeRatio,
    hasFull20DayHistory
  );

  return {
    card: {
      symbol: instrument.symbol,
      name: instrument.name,
      sector: instrument.sector,
      status,
      statusMessage,
      historyCount: Math.min(availableHistoryCount, REQUIRED_HISTORY_COUNT),
      requiredHistoryCount: REQUIRED_HISTORY_COUNT,
      unavailableMetrics,
      highestSeverity,
      summarySentence,
      metrics: {
        close: roundForDisplay(currentClose, 2),
        previousClose: previousClose !== null ? roundForDisplay(previousClose, 2) : null,
        previousCloseDate,
        dailyChangePercent:
          dailyChangePercent !== null ? roundForDisplay(dailyChangePercent, 2) : null,
        volume: Number(currentRecord.volume),
        averagePrevious20DayVolume:
          avgPrev20Volume !== null ? roundForDisplay(avgPrev20Volume, 2) : null,
        volumeRatio: volumeRatio !== null ? roundForDisplay(volumeRatio, 2) : null,
        previous20DayHigh: prev20High !== null ? roundForDisplay(prev20High, 2) : null,
        previous20DayLow: prev20Low !== null ? roundForDisplay(prev20Low, 2) : null,
      },
      flags,
      observations: flags.map((flag) => flag.message),
    },
    sortAbsDailyChange: dailyChangePercent !== null ? dailyChangePercent.abs() : null,
  };
}

/**
 * Sorts evaluated cards deterministically:
 * 1. Highest severity descending (CRITICAL > CAUTION > INFO > NONE)
 * 2. Stocks with available daily change before unavailable daily change
 * 3. Unrounded absolute daily percentage change descending
 * 4. Symbol ascending as a deterministic tie-breaker
 */
export function sortEvaluatedStockBriefs(items: EvaluatedStockResult[]): BriefStockCard[] {
  return [...items]
    .sort((a, b) => {
      const severityDiff =
        SEVERITY_RANK[b.card.highestSeverity] - SEVERITY_RANK[a.card.highestSeverity];
      if (severityDiff !== 0) {
        return severityDiff;
      }

      const aChange = a.sortAbsDailyChange;
      const bChange = b.sortAbsDailyChange;

      if (aChange !== null && bChange !== null) {
        const cmp = bChange.comparedTo(aChange);
        if (cmp !== 0) {
          return cmp;
        }
      } else if (aChange !== null && bChange === null) {
        return -1;
      } else if (aChange === null && bChange !== null) {
        return 1;
      }

      return a.card.symbol.localeCompare(b.card.symbol);
    })
    .map((item) => item.card);
}

/** Computes aggregate summary counts across all watchlist cards by highest severity. */
export function buildBriefSummary(cards: BriefStockCard[]): BriefSummary {
  const summary: BriefSummary = {
    totalStocks: cards.length,
    critical: 0,
    caution: 0,
    info: 0,
    noFlag: 0,
  };

  for (const card of cards) {
    switch (card.highestSeverity) {
      case 'CRITICAL':
        summary.critical += 1;
        break;
      case 'CAUTION':
        summary.caution += 1;
        break;
      case 'INFO':
        summary.info += 1;
        break;
      case 'NONE':
        summary.noFlag += 1;
        break;
    }
  }

  return summary;
}
