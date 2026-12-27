import type { PrismaClient } from '@prisma/client';
import type { InstrumentRecord } from '../types/domain';

export interface InstrumentRepository {
  findAll(search?: string): Promise<InstrumentRecord[]>;
  findBySymbol(symbol: string): Promise<InstrumentRecord | null>;
}

export class PrismaInstrumentRepository implements InstrumentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(search?: string): Promise<InstrumentRecord[]> {
    const trimmed = search?.trim();
    const rows = await this.prisma.instrument.findMany({
      where: trimmed
        ? {
            OR: [
              { symbol: { contains: trimmed, mode: 'insensitive' } },
              { name: { contains: trimmed, mode: 'insensitive' } },
              { sector: { contains: trimmed, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { symbol: 'asc' },
      select: {
        id: true,
        symbol: true,
        name: true,
        sector: true,
      },
    });
    return rows;
  }

  async findBySymbol(symbol: string): Promise<InstrumentRecord | null> {
    const normalized = symbol.trim().toUpperCase();
    return this.prisma.instrument.findUnique({
      where: { symbol: normalized },
      select: {
        id: true,
        symbol: true,
        name: true,
        sector: true,
      },
    });
  }
}
