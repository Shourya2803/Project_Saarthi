import cors from 'cors';
import express, { type Express } from 'express';
import { BriefController } from './controllers/brief.controller';
import { InstrumentController } from './controllers/instrument.controller';
import { WatchlistController } from './controllers/watchlist.controller';
import { errorHandler } from './middleware/error.middleware';
import { requestLogger } from './middleware/logger.middleware';
import { notFoundHandler } from './middleware/notFound.middleware';
import type { InstrumentRepository } from './repositories/instrument.repository';
import type { PriceRepository } from './repositories/price.repository';
import type { WatchlistRepository } from './repositories/watchlist.repository';
import { createBriefRouter } from './routes/brief.routes';
import { createInstrumentRouter } from './routes/instrument.routes';
import { createWatchlistRouter } from './routes/watchlist.routes';
import { BriefService } from './services/brief.service';
import { InstrumentService } from './services/instrument.service';
import { WatchlistService } from './services/watchlist.service';

export interface AppDependencies {
  instrumentRepository: InstrumentRepository;
  priceRepository: PriceRepository;
  watchlistRepository: WatchlistRepository;
  corsOrigins?: string[];
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  const allowedOrigins = deps.corsOrigins ?? ['http://localhost:3000'];

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server requests or non-browser tools with no Origin header.
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept'],
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(requestLogger);

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  const instrumentService = new InstrumentService(deps.instrumentRepository);
  const watchlistService = new WatchlistService(
    deps.watchlistRepository,
    deps.instrumentRepository
  );
  const briefService = new BriefService(deps.watchlistRepository, deps.priceRepository);

  const instrumentController = new InstrumentController(instrumentService);
  const watchlistController = new WatchlistController(watchlistService);
  const briefController = new BriefController(briefService);

  app.use('/api/instruments', createInstrumentRouter(instrumentController));
  app.use('/api/watchlist', createWatchlistRouter(watchlistController));
  app.use('/api/brief', createBriefRouter(briefController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
