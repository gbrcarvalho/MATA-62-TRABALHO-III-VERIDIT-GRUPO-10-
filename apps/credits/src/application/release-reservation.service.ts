import { Injectable } from '@nestjs/common';
import { CreditBalanceRepository } from '../domain/ports/credit-balance.repository.js';
import { CreditReservationRepository } from '../domain/ports/credit-reservation.repository.js';
import { ReservationStatus } from '../domain/credit-reservation.entity.js';
import { ReservationNotFound, ReservationAlreadySettled } from '../domain/errors.js';

@Injectable()
export class ReleaseReservationService {
  constructor(
    private readonly balances: CreditBalanceRepository,
    private readonly reservations: CreditReservationRepository,
  ) {}

  async execute(reservationId: string, userId: string): Promise<void> {
    const reservation = await this.reservations.findById(reservationId);
    if (!reservation) throw new ReservationNotFound(reservationId);
    if (reservation.isSettled()) throw new ReservationAlreadySettled(reservationId);

    const balance = await this.balances.findOrCreate(userId);
    balance.releaseReservation();
    await this.balances.save(balance);

    reservation.status = ReservationStatus.RELEASED;
    reservation.releasedAt = new Date();
    await this.reservations.save(reservation);
  }
}
