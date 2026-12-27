import type { InstrumentRepository } from '../repositories/instrument.repository';
import type { InstrumentDto } from '../types/domain';

export class InstrumentService {
  constructor(private readonly instrumentRepository: InstrumentRepository) {}

  async listInstruments(search?: string): Promise<InstrumentDto[]> {
    const records = await this.instrumentRepository.findAll(search);
    return records.map(({ symbol, name, sector }) => ({
      symbol,
      name,
      sector,
    }));
  }
}
