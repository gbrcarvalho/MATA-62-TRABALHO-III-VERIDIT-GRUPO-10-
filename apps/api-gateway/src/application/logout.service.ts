import { Injectable } from '@nestjs/common'
import { RevokedTokenRepository } from '../domain/outbound-ports.js'

@Injectable()
export class LogoutService {
  constructor(private readonly tokenRepository: RevokedTokenRepository) {}

  execute(jti: string, exp: number): void {
    this.tokenRepository.revoke(jti, exp)
  }
}
