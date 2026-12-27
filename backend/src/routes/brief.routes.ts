import { Router } from 'express';
import { z } from 'zod';
import type { BriefController } from '../controllers/brief.controller';
import { validate } from '../middleware/validate.middleware';
import { isValidIsoDate } from '../utils/date.utils';

const getBriefQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .refine(isValidIsoDate, {
      message: 'date must be a valid calendar date formatted as YYYY-MM-DD.',
    })
    .optional(),
});

export function createBriefRouter(controller: BriefController): Router {
  const router = Router();
  router.get('/', validate({ query: getBriefQuerySchema }), controller.getBrief);
  return router;
}
