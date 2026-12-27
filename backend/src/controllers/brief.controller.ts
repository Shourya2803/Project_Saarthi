import type { NextFunction, Request, Response } from 'express';
import type { BriefService } from '../services/brief.service';
import { sendSuccess } from '../utils/response.utils';

export class BriefController {
  constructor(private readonly briefService: BriefService) {}

  getBrief = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      const brief = await this.briefService.generateBrief(date);
      sendSuccess(res, brief);
    } catch (err) {
      next(err);
    }
  };
}
