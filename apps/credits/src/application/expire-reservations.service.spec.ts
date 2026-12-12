import { ExpireReservationsService } from './expire-reservations.service.js';
import { InMemoryCreditBalanceRepository } from '../infra/repositories/in-memory-credit-balance.repository.js';
import { InMemoryCreditReservationRepository } from '../infra/repositories/in-memory-credit-reservation.repository.js';
import { CreditReservation, ReservationStatus } from '../domain/credit-reservation.entity.js';
import { CreditBalance } from '../domain/credit-balance.entity.js';

describe('ExpireReservationsService', () => {
  let service: ExpireReservationsService;
  let balanceRepo: InMemoryCreditBalanceRepository;
  let reservationRepo: InMemoryCreditReservationRepository;

  beforeEach(() => {
    balanceRepo = new InMemoryCreditBalanceRepository();
    reservationRepo = new InMemoryCreditReservationRepository();
    service = new ExpireReservationsService(balanceRepo, reservationRepo);
  });

  it('expira reservas com expiresAt no passado e libera saldo', async () => {
    const balance = new CreditBalance('user-1', 0, 1); // 1 reservado
    await balanceRepo.save(balance);

    const past = new Date(Date.now() - 60_000); // 1 minuto atrás
    const reservation = new CreditReservation('res-1', 'user-1', ReservationStatus.RESERVED, past, past);
    await reservationRepo.save(reservation);

    const count = await service.execute();

    expect(count).toBe(1);
    expect(reservation.status).toBe(ReservationStatus.EXPIRED);

    const updatedBalance = await balanceRepo.findByUserId('user-1');
    expect(updatedBalance!.available).toBe(1);
    expect(updatedBalance!.reserved).toBe(0);
  });

  it('não toca reservas com expiresAt no futuro', async () => {
    const balance = new CreditBalance('user-1', 0, 1);
    await balanceRepo.save(balance);

    const future = new Date(Date.now() + 60_000); // 1 minuto no futuro
    const reservation = new CreditReservation('res-2', 'user-1', ReservationStatus.RESERVED, new Date(), future);
    await reservationRepo.save(reservation);

    const count = await service.execute();

    expect(count).toBe(0);
    expect(reservation.status).toBe(ReservationStatus.RESERVED);
  });
});
