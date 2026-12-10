import {
  CreditReservationAlreadySettled,
  CreditReservationNotFound,
  CreditsUnavailable,
  InsufficientCredits,
} from '../../domain/errors.js';
import { CreditsGateway } from '../../domain/ports/credits.gateway.js';

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export class HttpCreditsGateway extends CreditsGateway {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
  ) {
    super();
  }

  async reserve(userId: string): Promise<string> {
    const response = await this.request('POST', '/credits/reservations', userId);

    if (response.status === 422) throw new InsufficientCredits();

    if (!response.ok) {
      throw new CreditsUnavailable(`Serviço de Créditos respondeu ${response.status} na reserva`);
    }

    const body = (await response.json().catch(() => null)) as { reservationId?: unknown } | null;

    if (typeof body?.reservationId !== 'string' || body.reservationId.length === 0) {
      throw new CreditsUnavailable('Resposta inválida do Serviço de Créditos na reserva');
    }

    return body.reservationId;
  }

  async commit(userId: string, reservationId: string): Promise<void> {
    await this.settle(userId, reservationId, 'commit');
  }

  async release(userId: string, reservationId: string): Promise<void> {
    await this.settle(userId, reservationId, 'release');
  }

  private async settle(
    userId: string,
    reservationId: string,
    action: 'commit' | 'release',
  ): Promise<void> {
    const path = `/credits/reservations/${encodeURIComponent(reservationId)}/${action}`;
    const response = await this.request('POST', path, userId);

    if (response.ok) return;

    if (response.status === 404) throw new CreditReservationNotFound(reservationId);

    if (response.status === 409) throw new CreditReservationAlreadySettled(reservationId);

    throw new CreditsUnavailable(`Serviço de Créditos respondeu ${response.status} em ${action}`);
  }

  private async request(method: string, path: string, userId: string): Promise<Response> {
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: { 'X-User-Id': userId },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new CreditsUnavailable(`Serviço de Créditos inacessível: ${reason}`);
    }
  }
}
