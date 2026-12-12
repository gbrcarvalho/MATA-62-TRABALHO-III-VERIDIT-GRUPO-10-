import { LogoutService } from './logout.service.js'
import { MockRevokedTokenRepository } from '../mocks/mock-revoked-token.repository.js'

describe('Logout Feature', () => {
  let logoutService: LogoutService
  let tokenRepository: MockRevokedTokenRepository

  const jti = 'token-id'
  const exp = 1893456000

  beforeEach(() => {
    tokenRepository = new MockRevokedTokenRepository()
    logoutService = new LogoutService(tokenRepository)
  })

  it('should revoke the token when logout successful', () => {
    logoutService.execute(jti, exp)

    expect(tokenRepository.isRevoked(jti)).toBe(true)
    expect(tokenRepository.revokedTokens.get(jti)).toBe(exp)
  })
})
