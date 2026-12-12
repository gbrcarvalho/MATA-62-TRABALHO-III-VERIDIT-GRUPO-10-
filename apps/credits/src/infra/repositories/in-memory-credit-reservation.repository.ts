import { CreditReservation } from '../../domain/credit-reservation.entity.js';
import { CreditReservationRepository } from '../../domain/ports/credit-reservation.repository.js';

export class InMemoryCreditReservationRepository extends CreditReservationRepository {
  private readonly reservations: Map<string, CreditReservation> = new Map();

  async save(reservation: CreditReservation): Promise<CreditReservation> {
    this.reservations.set(reservation.id, reservation);
    return reservation;
  }

  async findById(id: string): Promise<CreditReservation | null> {
    return this.reservations.get(id) ?? null;
  }

  async findExpired(now: Date): Promise<CreditReservation[]> {
    return [...this.reservations.values()].filter((r) => r.isExpired(now));
  }
}
