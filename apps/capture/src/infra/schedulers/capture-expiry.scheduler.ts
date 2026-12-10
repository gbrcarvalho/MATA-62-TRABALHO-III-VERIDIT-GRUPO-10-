import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ExpireStaleCapturesService } from '../../application/expire-stale-captures.service.js';
import { errorMessage } from '../../application/error-message.js';
import { CAPTURE_CONFIG, type CaptureConfig } from '../config/capture.config.js';

const EXPIRY_INTERVAL_MS = 5 * 60_000;

@Injectable()
export class CaptureExpiryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CaptureExpiryScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(CAPTURE_CONFIG) private readonly config: CaptureConfig,
    private readonly expireStaleCaptures: ExpireStaleCapturesService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), EXPIRY_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    try {
      const interrupted = await this.expireStaleCaptures.execute(this.config.maxDurationMinutes);

      if (interrupted > 0) {
        this.logger.warn(`${interrupted} captura(s) expirada(s) por tempo máximo`);
      }
    } catch (error) {
      this.logger.error(`Falha no ciclo de expiração: ${errorMessage(error)}`);
    }
  }
}
