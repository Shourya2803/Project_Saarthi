import type { NextFunction, Request, Response } from 'express';
import type { WatchlistService } from '../services/watchlist.service';
import { sendSuccess } from '../utils/response.utils';

export class WatchlistController {
  constructor(private readonly watchlistService: WatchlistService) {}

  list = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const items = await this.watchlistService.getWatchlist();
      sendSuccess(res, items);
    } catch (err) {
      next(err);
    }
  };

  add = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { symbol } = req.body as { symbol: string };
      const item = await this.watchlistService.addToWatchlist(symbol);
      sendSuccess(res, item, 201);
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { symbol } = req.params as { symbol: string };
      await this.watchlistService.removeFromWatchlist(symbol);
      sendSuccess(res, { symbol: symbol.trim().toUpperCase(), removed: true });
    } catch (err) {
      next(err);
    }
  };
}
