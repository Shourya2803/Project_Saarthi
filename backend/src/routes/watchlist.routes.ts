import { Router } from 'express';
import { z } from 'zod';
import type { WatchlistController } from '../controllers/watchlist.controller';
import { validate } from '../middleware/validate.middleware';

const symbolSchema = z
  .string()
  .trim()
  .min(1, 'Symbol is required.')
  .max(32, 'Symbol is too long.')
  .regex(/^[A-Za-z0-9._-]+$/, 'Symbol contains invalid characters.');

const addWatchlistBodySchema = z.object({
  symbol: symbolSchema,
});

const removeWatchlistParamsSchema = z.object({
  symbol: symbolSchema,
});

export function createWatchlistRouter(controller: WatchlistController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post('/', validate({ body: addWatchlistBodySchema }), controller.add);
  router.delete('/:symbol', validate({ params: removeWatchlistParamsSchema }), controller.remove);
  return router;
}
