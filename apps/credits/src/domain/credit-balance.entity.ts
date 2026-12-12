import { InsufficientCredits } from './errors.js';

export class CreditBalance {
  constructor(
    public readonly userId: string,
    public available: number = 0,
    public reserved: number = 0,
    public updatedAt: Date = new Date(),
  ) {}

  credit(amount: number): void {
    if (amount <= 0) throw new Error('O valor creditado deve ser positivo');
    this.available += amount;
    this.updatedAt = new Date();
  }

  reserve(): void {
    if (this.available < 1) throw new InsufficientCredits();
    this.available -= 1;
    this.reserved += 1;
    this.updatedAt = new Date();
  }

  releaseReservation(): void {
    if (this.reserved < 1) throw new Error('Nenhuma reserva para liberar');
    this.reserved -= 1;
    this.available += 1;
    this.updatedAt = new Date();
  }

  commitReservation(): void {
    if (this.reserved < 1) throw new Error('Nenhuma reserva para confirmar');
    this.reserved -= 1;
    this.updatedAt = new Date();
  }
}
