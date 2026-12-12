import { RevokedTokenRepository } from '../domain/outbound-ports.js'

export class InMemoryTokenRepository implements RevokedTokenRepository {
  private revokedTokensMap = new Map<string, boolean>()

  revoke(jti: string, exp: number): void {
    this.revokedTokensMap.set(jti, true)

    const now = Date.now()
    const expirationTimeInMs = exp * 1000
    const expired = expirationTimeInMs < now
    if (expired) return

    const expirationTimeLeft = expirationTimeInMs - now

    setTimeout(() => this.revokedTokensMap.delete(jti), expirationTimeLeft)
  }

  isRevoked(jti: string): boolean {
    return this.revokedTokensMap.get(jti) ?? false
  }
}
