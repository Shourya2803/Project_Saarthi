import type { PriceRepository } from '../repositories/price.repository';
import type { WatchlistRepository } from '../repositories/watchlist.repository';
import type { BriefResponse } from '../types/domain';
import {
  REQUIRED_HISTORY_COUNT,
  buildBriefSummary,
  evaluateStockBrief,
  sortEvaluatedStockBriefs,
} from './calculation.service';

export class BriefService {
  constructor(
    private readonly watchlistRepository: WatchlistRepository,
    private readonly priceRepository: PriceRepository
  ) {}

  async generateBrief(requestedDate?: string): Promise<BriefResponse> {
    const [availableDates, watchlist] = await Promise.all([
      this.priceRepository.getAvailableDates(),
      this.watchlistRepository.findAll(),
    ]);

    const latestAvailableDate = availableDates[0] ?? null;
    const effectiveDate = requestedDate ?? latestAvailableDate;
    const generatedAt = new Date().toISOString();

    if (!effectiveDate || watchlist.length === 0) {
      return {
        date: effectiveDate,
        latestAvailableDate,
        availableDates,
        generatedAt,
        summary: buildBriefSummary([]),
        stocks: [],
      };
    }

    const instrumentIds = watchlist.map((item) => item.instrumentId);
    const pricesByInstrument = await this.priceRepository.getRecentPricesByInstrument(
      instrumentIds,
      effectiveDate,
      REQUIRED_HISTORY_COUNT
    );

    const evaluated = watchlist.map((item) => {
      const records = pricesByInstrument.get(item.instrumentId) ?? [];
      return evaluateStockBrief(item.instrument, effectiveDate, records);
    });

    const sortedCards = sortEvaluatedStockBriefs(evaluated);
    const summary = buildBriefSummary(sortedCards);

    return {
      date: effectiveDate,
      latestAvailableDate,
      availableDates,
      generatedAt,
      summary,
      stocks: sortedCards,
    };
  }
}
