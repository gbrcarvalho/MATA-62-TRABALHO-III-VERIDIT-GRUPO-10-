import { CreditBalance } from './credit-balance.entity.js';
import { InsufficientCredits } from './errors.js';

describe('CreditBalance', () => {
  it('credit incrementa available', () => {
    const b = new CreditBalance('user-1');
    b.credit(5);
    expect(b.available).toBe(5);
    expect(b.reserved).toBe(0);
  });

  it('reserve move 1 de available para reserved', () => {
    const b = new CreditBalance('user-1', 3);
    b.reserve();
    expect(b.available).toBe(2);
    expect(b.reserved).toBe(1);
  });

  it('reserve com saldo zero lança InsufficientCredits', () => {
    const b = new CreditBalance('user-1', 0);
    expect(() => b.reserve()).toThrow(InsufficientCredits);
  });

  it('commitReservation decrementa reserved sem devolver para available', () => {
    const b = new CreditBalance('user-1', 0, 1);
    b.commitReservation();
    expect(b.reserved).toBe(0);
    expect(b.available).toBe(0);
  });

  it('releaseReservation devolve de reserved para available', () => {
    const b = new CreditBalance('user-1', 0, 1);
    b.releaseReservation();
    expect(b.reserved).toBe(0);
    expect(b.available).toBe(1);
  });

  it('credit lança erro para valor não positivo', () => {
    const b = new CreditBalance('user-1');
    expect(() => b.credit(0)).toThrow();
    expect(() => b.credit(-1)).toThrow();
  });
});
