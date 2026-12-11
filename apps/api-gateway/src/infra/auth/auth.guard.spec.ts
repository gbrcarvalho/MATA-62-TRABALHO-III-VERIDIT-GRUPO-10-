import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard, AuthenticatedRequest } from './auth.guard.js';
import { TokenPayload, TokenVerificator } from '../../domain/outbound-ports.js';
import { MockRevokedTokenRepository } from '../../mocks/mock-revoked-token.repository.js';

function contextWith(authorization?: string): ExecutionContext {
  const request = { headers: { authorization } };

  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('AuthGuard', () => {
  const payload: TokenPayload = {
    sub: '1',
    name: 'Maria Silva',
    email: 'user@email.com',
    type: 0,
    jti: 'token-id',
    exp: 1893456000,
  };

  let verify: ReturnType<typeof vi.fn>;
  let tokenRepository: MockRevokedTokenRepository;
  let guard: AuthGuard;

  beforeEach(() => {
    verify = vi.fn();
    tokenRepository = new MockRevokedTokenRepository();
    guard = new AuthGuard({ verify } as unknown as TokenVerificator, tokenRepository);
  });

  it('should allow a valid bearer token and attach the payload to the request', () => {
    verify.mockReturnValue(payload);
    const context = contextWith('Bearer valid-token');

    expect(guard.canActivate(context)).toBe(true);
    expect(verify).toHaveBeenCalledWith('valid-token');
    expect(context.switchToHttp().getRequest<AuthenticatedRequest>().user).toEqual(payload);
  });

  it('should throw an error when token is revoked', () => {
    verify.mockReturnValue(payload);
    tokenRepository.revoke(payload.jti, payload.exp);

    expect(() => guard.canActivate(contextWith('Bearer valid-token'))).toThrow(
      UnauthorizedException,
    );
  });

  it('should throw an error when authorization header is missing', () => {
    expect(() => guard.canActivate(contextWith())).toThrow(UnauthorizedException);
    expect(verify).not.toHaveBeenCalled();
  });

  it('should throw an error when scheme is not Bearer', () => {
    expect(() => guard.canActivate(contextWith('Basic valid-token'))).toThrow(
      UnauthorizedException,
    );
    expect(verify).not.toHaveBeenCalled();
  });

  it('should accept the bearer scheme case-insensitively', () => {
    verify.mockReturnValue(payload);

    expect(guard.canActivate(contextWith('bearer valid-token'))).toBe(true);
    expect(verify).toHaveBeenCalledWith('valid-token');
  });

  it('should throw an error when token verification fails', () => {
    verify.mockImplementation(() => {
      throw new Error('invalid signature');
    });

    expect(() => guard.canActivate(contextWith('Bearer invalid-token'))).toThrow(
      UnauthorizedException,
    );
  });

  it('should throw an error when the token payload is missing required claims', () => {
    verify.mockReturnValue({ ...payload, jti: undefined } as unknown as TokenPayload);

    expect(() => guard.canActivate(contextWith('Bearer valid-token'))).toThrow(
      UnauthorizedException,
    );
  });
});
