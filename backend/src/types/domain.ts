export type FlagType =
  | 'LARGE_MOVE'
  | 'NOTABLE_MOVE'
  | 'VOLUME_SPIKE'
  | 'NEW_20_DAY_HIGH'
  | 'NEW_20_DAY_LOW';

export type FlagSeverity = 'CRITICAL' | 'CAUTION' | 'INFO';

export type HighestSeverity = FlagSeverity | 'NONE';

export type StockDataStatus = 'AVAILABLE' | 'INSUFFICIENT_HISTORY' | 'NO_DATA_FOR_DATE';

export interface InstrumentDto {
  symbol: string;
  name: string;
  sector: string;
}

export interface InstrumentRecord extends InstrumentDto {
  id: number;
}

export interface WatchlistItemDto {
  symbol: string;
  name: string;
  sector: string;
  addedAt: string;
}

export interface WatchlistRecord {
  id: number;
  instrumentId: number;
  createdAt: Date;
  instrument: InstrumentRecord;
}

export interface PriceRecord {
  instrumentId: number;
  /** ISO date string YYYY-MM-DD */
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: bigint;
}

export interface BriefFlag {
  type: FlagType;
  severity: FlagSeverity;
  message: string;
}

export interface BriefMetrics {
  close: number | null;
  previousClose: number | null;
  previousCloseDate: string | null;
  dailyChangePercent: number | null;
  volume: number | null;
  averagePrevious20DayVolume: number | null;
  volumeRatio: number | null;
  previous20DayHigh: number | null;
  previous20DayLow: number | null;
}

export interface BriefStockCard {
  symbol: string;
  name: string;
  sector: string;
  status: StockDataStatus;
  statusMessage: string | null;
  historyCount: number;
  requiredHistoryCount: number;
  unavailableMetrics: string[];
  highestSeverity: HighestSeverity;
  summarySentence: string | null;
  metrics: BriefMetrics;
  flags: BriefFlag[];
  observations: string[];
}

export interface BriefSummary {
  totalStocks: number;
  critical: number;
  caution: number;
  info: number;
  noFlag: number;
}

export interface BriefResponse {
  date: string | null;
  latestAvailableDate: string | null;
  availableDates: string[];
  generatedAt: string;
  summary: BriefSummary;
  stocks: BriefStockCard[];
}
