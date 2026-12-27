import type { NextFunction, Request, Response } from 'express';
import type { InstrumentService } from '../services/instrument.service';
import { sendSuccess } from '../utils/response.utils';

export class InstrumentController {
  constructor(private readonly instrumentService: InstrumentService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const instruments = await this.instrumentService.listInstruments(search);
      sendSuccess(res, instruments);
    } catch (err) {
      next(err);
    }
  };
}
