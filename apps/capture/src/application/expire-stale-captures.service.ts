import { Injectable, Logger } from '@nestjs/common';
import { TimestampProvider } from '@veridit/integrity';
import { CaptureStatus } from '../domain/enums.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { errorMessage } from './error-message.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';

export const TIMEOUT_INTERRUPTION_REASON = 'Tempo máximo de captura excedido';

const MS_PER_MINUTE = 60_000;

@Injectable()
export class ExpireStaleCapturesService {
  private readonly logger = new Logger(ExpireStaleCapturesService.name);

  constructor(
    private readonly captures: CaptureRepository,
    private readonly interruptCapture: InterruptCaptureService,
    private readonly timestamps: TimestampProvider,
  ) {}

  async execute(maxDurationMinutes: number): Promise<number> {
    const cutoff = this.timestamps.now().getTime() - maxDurationMinutes * MS_PER_MINUTE;
    const stale = (await this.captures.findAll()).filter(
      (capture) =>
        (capture.status === CaptureStatus.CAPTURING || capture.status === CaptureStatus.SEALING) &&
        capture.startedAt.getTime() < cutoff,
    );

    let interrupted = 0;

    for (const capture of stale) {
      try {
        await this.interruptCapture.interrupt(capture, TIMEOUT_INTERRUPTION_REASON);
        interrupted += 1;
      } catch (error) {
        this.logger.error(`Falha ao expirar captura ${capture.id}: ${errorMessage(error)}`);
      }
    }

    return interrupted;
  }
}
