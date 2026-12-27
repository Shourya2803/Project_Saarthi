import { createApp } from './app';
import { env } from './config/env';
import { disconnectPrisma, getPrismaClient } from './config/prisma';
import { PrismaInstrumentRepository } from './repositories/instrument.repository';
import { PrismaPriceRepository } from './repositories/price.repository';
import { PrismaWatchlistRepository } from './repositories/watchlist.repository';

function bootstrap(): void {
  if (!env.DATABASE_URL) {
    console.error('DATABASE_URL environment variable must be configured.');
    process.exit(1);
  }

  const prisma = getPrismaClient();

  const app = createApp({
    instrumentRepository: new PrismaInstrumentRepository(prisma),
    priceRepository: new PrismaPriceRepository(prisma),
    watchlistRepository: new PrismaWatchlistRepository(prisma),
    corsOrigins: env.corsOrigins,
  });

  const server = app.listen(env.PORT, () => {
    console.log(
      `Mini Morning Brief API listening on port ${env.PORT} (${env.NODE_ENV})`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
