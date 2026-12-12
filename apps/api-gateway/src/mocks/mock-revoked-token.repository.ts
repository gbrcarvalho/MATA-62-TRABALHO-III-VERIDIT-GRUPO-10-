import { Injectable } from '@nestjs/common'
import { RevokedTokenRepository } from '../domain/outbound-ports.js'

@Injectable()
export class MockRevokedTokenRepository implements RevokedTokenRepository {
  readonly revokedTokens = new Map<string, number>()

  revoke(jti: string, exp: number): void {
    this.revokedTokens.set(jti, exp)
  }

  isRevoked(jti: string): boolean {
    return this.revokedTokens.has(jti)
  }
}
