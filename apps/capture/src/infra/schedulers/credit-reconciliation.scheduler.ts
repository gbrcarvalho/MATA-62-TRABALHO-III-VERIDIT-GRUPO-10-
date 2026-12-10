import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { dirname, join } from 'node:path';
import { ReconcileCreditsService } from '../../application/reconcile-credits.service.js';
import { errorMessage } from '../../application/error-message.js';
import { CAPTURE_CONFIG, type CaptureConfig } from '../config/capture.config.js';
import { FileLock } from '../files/file-lock.js';

const MS_PER_MINUTE = 60_000;
const LOCK_STALE_AFTER_MS = 10 * MS_PER_MINUTE;

@Injectable()
export class CreditReconciliationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CreditReconciliationScheduler.name);
  private readonly intervalMs: number;
  private readonly lock: FileLock;
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(CAPTURE_CONFIG) config: CaptureConfig,
    private readonly reconcile: ReconcileCreditsService,
  ) {
    this.intervalMs = config.reconcileIntervalMinutes * MS_PER_MINUTE;
    this.lock = new FileLock(
      join(dirname(config.captureDbPath), 'captures.lock'),
      LOCK_STALE_AFTER_MS,
    );
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    try {
      const release = await this.lock.tryAcquire();

      if (!release) return;

      try {
        const settled = await this.reconcile.execute();

        if (settled > 0) {
          this.logger.log(`${settled} captura(s) com crédito reconciliada(s)`);
        }
      } finally {
        await release();
      }
    } catch (error) {
      this.logger.error(`Falha na reconciliação de créditos: ${errorMessage(error)}`);
    }
  }
}
