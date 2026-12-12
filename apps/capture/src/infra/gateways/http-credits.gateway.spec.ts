import { describe, expect, it, vi } from 'vitest';
import {
  CreditReservationAlreadySettled,
  CreditReservationNotFound,
  CreditsUnavailable,
  InsufficientCredits,
} from '../../domain/errors.js';
import { HttpCreditsGateway } from './http-credits.gateway.js';

const BASE = 'http://credits.test';

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function gatewayWith(fetchImpl: (input: string, init: RequestInit) => Promise<Response>) {
  const spy = vi.fn(fetchImpl);
  return { gateway: new HttpCreditsGateway(BASE, 1000, spy), spy };
}

describe('HttpCreditsGateway', () => {
  it('reserva crédito e devolve o reservationId, enviando X-User-Id', async () => {
    const { gateway, spy } = gatewayWith(async () => json(201, { reservationId: 'r-1' }));

    expect(await gateway.reserve('user-1')).toBe('r-1');
    expect(spy).toHaveBeenCalledWith(
      `${BASE}/credits/reservations`,
      expect.objectContaining({
        method: 'POST',
        headers: { 'X-User-Id': 'user-1' },
      }),
    );
  });

  it('traduz 422 na reserva em saldo insuficiente', async () => {
    const { gateway } = gatewayWith(async () => json(422, { message: 'sem saldo' }));

    await expect(gateway.reserve('user-1')).rejects.toThrow(InsufficientCredits);
  });

  it.each([404, 409, 500, 503])('traduz %i na reserva em indisponibilidade', async (status) => {
    const { gateway } = gatewayWith(async () => json(status));

    await expect(gateway.reserve('user-1')).rejects.toThrow(CreditsUnavailable);
  });

  it('traduz resposta sem reservationId em indisponibilidade', async () => {
    const { gateway } = gatewayWith(async () => json(201, {}));

    await expect(gateway.reserve('user-1')).rejects.toThrow(/Resposta inválida/);
  });

  it('traduz falha de rede e timeout em indisponibilidade', async () => {
    const { gateway } = gatewayWith(async () => {
      throw new DOMException('The operation was aborted', 'TimeoutError');
    });

    await expect(gateway.reserve('user-1')).rejects.toThrow(CreditsUnavailable);
  });

  it('confirma o débito com sucesso', async () => {
    const { gateway, spy } = gatewayWith(async () => json(200));

    await gateway.commit('user-1', 'r-1');

    expect(spy.mock.calls[0][0]).toBe(`${BASE}/credits/reservations/r-1/commit`);
  });

  it('traduz 404 no commit em reserva inexistente', async () => {
    const { gateway } = gatewayWith(async () => json(404));

    await expect(gateway.commit('user-1', 'r-1')).rejects.toThrow(CreditReservationNotFound);
  });

  it('traduz 409 no commit em reserva já liquidada', async () => {
    const { gateway } = gatewayWith(async () => json(409));

    await expect(gateway.commit('user-1', 'r-1')).rejects.toThrow(CreditReservationAlreadySettled);
  });

  it('libera a reserva pelo endpoint de release', async () => {
    const { gateway, spy } = gatewayWith(async () => json(200));

    await gateway.release('user-1', 'r-1');

    expect(spy.mock.calls[0][0]).toBe(`${BASE}/credits/reservations/r-1/release`);
  });

  it('traduz erro 5xx no commit em indisponibilidade', async () => {
    const { gateway } = gatewayWith(async () => json(500));

    await expect(gateway.commit('user-1', 'r-1')).rejects.toThrow(CreditsUnavailable);
  });
});
