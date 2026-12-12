export abstract class CreditsGateway {
  abstract reserve(userId: string): Promise<string>;
  abstract commit(userId: string, reservationId: string): Promise<void>;
  abstract release(userId: string, reservationId: string): Promise<void>;
}
