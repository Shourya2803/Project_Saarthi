import { Router } from 'express';
import { z } from 'zod';
import type { InstrumentController } from '../controllers/instrument.controller';
import { validate } from '../middleware/validate.middleware';

const listInstrumentsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export function createInstrumentRouter(controller: InstrumentController): Router {
  const router = Router();
  router.get('/', validate({ query: listInstrumentsQuerySchema }), controller.list);
  return router;
}
