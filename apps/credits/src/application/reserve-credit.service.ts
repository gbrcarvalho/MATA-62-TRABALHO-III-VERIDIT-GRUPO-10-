import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreditBalanceRepository } from '../domain/ports/credit-balance.repository.js';
import { CreditReservationRepository } from '../domain/ports/credit-reservation.repository.js';
import { CreditReservation, ReservationStatus } from '../domain/credit-reservation.entity.js';

@Injectable()
export class ReserveCreditService {
  constructor(
    private readonly balances: CreditBalanceRepository,
    private readonly reservations: CreditReservationRepository,
  ) {}

  async execute(userId: string, ttlMinutes: number = 30): Promise<string> {
    const balance = await this.balances.findOrCreate(userId);
    balance.reserve(); // lança InsufficientCredits se saldo = 0
    await this.balances.save(balance);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);
    const reservation = new CreditReservation(
      uuidv4(),
      userId,
      ReservationStatus.RESERVED,
      now,
      expiresAt,
    );

    await this.reservations.save(reservation);
    return reservation.id;
  }
}
