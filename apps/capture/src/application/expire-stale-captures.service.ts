import { Injectable, Logger } from '@nestjs/common';
import { TimestampProvider } from '@veridit/integrity';
import { CaptureStatus } from '../domain/enums.js';
import { EmptyCapture } from '../domain/errors.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { CompleteCaptureService } from './complete-capture.service.js';
import { errorMessage } from './error-message.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';

export const TIMEOUT_INTERRUPTION_REASON = 'Tempo máximo de captura excedido';
export const TIMEOUT_COMPLETION_REASON = 'Concluída automaticamente por tempo máximo';

const MS_PER_MINUTE = 60_000;
const ACTIVE_STATUSES = [
  CaptureStatus.RESERVED,
  CaptureStatus.CAPTURING,
  CaptureStatus.SEALING,
];

@Injectable()
export class ExpireStaleCapturesService {
  private readonly logger = new Logger(ExpireStaleCapturesService.name);

  constructor(
    private readonly captures: CaptureRepository,
    private readonly completeCapture: CompleteCaptureService,
    private readonly interruptCapture: InterruptCaptureService,
    private readonly timestamps: TimestampProvider,
  ) {}

  async execute(maxDurationMinutes: number): Promise<number> {
    const cutoff = this.timestamps.now().getTime() - maxDurationMinutes * MS_PER_MINUTE;
    const stale = (await this.captures.findAll()).filter(
      (capture) =>
        ACTIVE_STATUSES.includes(capture.status) &&
        (capture.sessionStartedAt ?? capture.startedAt).getTime() < cutoff,
    );

    let expired = 0;

    for (const capture of stale) {
      try {
        if (capture.status === CaptureStatus.RESERVED) {
          await this.interruptCapture.interrupt(capture, TIMEOUT_INTERRUPTION_REASON);
        } else {
          capture.addEvent({ type: 'STATUS_CHANGED', message: TIMEOUT_COMPLETION_REASON });
          await this.completeCapture.finish(capture);
        }
        expired += 1;
      } catch (error) {
        if (error instanceof EmptyCapture) {
          expired += 1;
          continue;
        }

        this.logger.error(`Falha ao expirar captura ${capture.id}: ${errorMessage(error)}`);
      }
    }

    return expired;
  }
}
