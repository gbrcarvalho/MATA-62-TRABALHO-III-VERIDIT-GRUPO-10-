import { Injectable } from '@nestjs/common';
import { CreditBalanceRepository } from '../domain/ports/credit-balance.repository.js';
import { CreditReservationRepository } from '../domain/ports/credit-reservation.repository.js';
import { ReservationStatus } from '../domain/credit-reservation.entity.js';

@Injectable()
export class ExpireReservationsService {
  constructor(
    private readonly balances: CreditBalanceRepository,
    private readonly reservations: CreditReservationRepository,
  ) {}

  async execute(): Promise<number> {
    const now = new Date();
    const expired = await this.reservations.findExpired(now);

    for (const reservation of expired) {
      const balance = await this.balances.findOrCreate(reservation.userId);
      balance.releaseReservation();
      await this.balances.save(balance);

      reservation.status = ReservationStatus.EXPIRED;
      await this.reservations.save(reservation);
    }

    return expired.length;
  }
}
