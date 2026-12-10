import {
  CreditReservationAlreadySettled,
  CreditReservationNotFound,
  CreditsUnavailable,
  InsufficientCredits,
} from '../../domain/errors.js';
import { CreditsGateway } from '../../domain/ports/credits.gateway.js';

type Reservation = {
  userId: string;
  state: 'RESERVED' | 'COMMITTED' | 'RELEASED';
};

export class InMemoryCreditsGateway extends CreditsGateway {
  private balance = 10;
  private unavailable = false;
  private sequence = 0;
  private readonly reservations = new Map<string, Reservation>();

  get availableBalance(): number {
    return this.balance;
  }

  get reservationStates(): Record<string, Reservation['state']> {
    return Object.fromEntries([...this.reservations].map(([id, r]) => [id, r.state]));
  }

  setBalance(value: number): void {
    this.balance = value;
  }

  setUnavailable(value: boolean): void {
    this.unavailable = value;
  }

  expire(reservationId: string): void {
    this.reservations.delete(reservationId);
  }

  async reserve(userId: string): Promise<string> {
    this.assertAvailable();

    if (this.balance < 1) throw new InsufficientCredits();

    this.balance -= 1;
    this.sequence += 1;

    const reservationId = `reservation-${this.sequence}`;
    this.reservations.set(reservationId, { userId, state: 'RESERVED' });

    return reservationId;
  }

  async commit(userId: string, reservationId: string): Promise<void> {
    this.assertAvailable();

    const reservation = this.findOwned(userId, reservationId);

    if (reservation.state !== 'RESERVED') {
      throw new CreditReservationAlreadySettled(reservationId);
    }

    reservation.state = 'COMMITTED';
  }

  async release(userId: string, reservationId: string): Promise<void> {
    this.assertAvailable();

    const reservation = this.findOwned(userId, reservationId);

    if (reservation.state !== 'RESERVED') {
      throw new CreditReservationAlreadySettled(reservationId);
    }

    reservation.state = 'RELEASED';
    this.balance += 1;
  }

  private assertAvailable(): void {
    if (this.unavailable) throw new CreditsUnavailable();
  }

  private findOwned(userId: string, reservationId: string): Reservation {
    const reservation = this.reservations.get(reservationId);

    if (!reservation || reservation.userId !== userId) {
      throw new CreditReservationNotFound(reservationId);
    }

    return reservation;
  }
}
