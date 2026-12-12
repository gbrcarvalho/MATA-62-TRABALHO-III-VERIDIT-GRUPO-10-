import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ExpireReservationsService } from '../../application/expire-reservations.service.js';

@Injectable()
export class ReservationExpiryScheduler {
  private readonly logger = new Logger(ReservationExpiryScheduler.name);

  constructor(private readonly expireService: ExpireReservationsService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleExpiry(): Promise<void> {
    const count = await this.expireService.execute();
    if (count > 0) {
      this.logger.log(`${count} reserva(s) expirada(s) e liberada(s)`);
    }
  }
}
