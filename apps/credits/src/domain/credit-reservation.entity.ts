export enum ReservationStatus {
  RESERVED = 'RESERVED',
  COMMITTED = 'COMMITTED',
  RELEASED = 'RELEASED',
  EXPIRED = 'EXPIRED',
}

export class CreditReservation {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public status: ReservationStatus,
    public readonly createdAt: Date,
    public readonly expiresAt: Date,
    public committedAt?: Date,
    public releasedAt?: Date,
  ) {}

  isSettled(): boolean {
    return (
      this.status === ReservationStatus.COMMITTED ||
      this.status === ReservationStatus.RELEASED ||
      this.status === ReservationStatus.EXPIRED
    );
  }

  isExpired(now: Date): boolean {
    return this.status === ReservationStatus.RESERVED && this.expiresAt < now;
  }
}
