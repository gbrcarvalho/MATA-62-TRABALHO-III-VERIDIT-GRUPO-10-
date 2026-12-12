import { CreditReservation } from '../credit-reservation.entity.js';

export abstract class CreditReservationRepository {
  abstract save(reservation: CreditReservation): Promise<CreditReservation>;
  abstract findById(id: string): Promise<CreditReservation | null>;
  abstract findExpired(now: Date): Promise<CreditReservation[]>;
}
