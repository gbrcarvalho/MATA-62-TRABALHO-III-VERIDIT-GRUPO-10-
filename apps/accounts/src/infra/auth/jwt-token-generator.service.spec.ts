import { JwtService } from '@nestjs/jwt';
import { UserType } from '../../domain/account.js';
import { JwtTokenGeneratorService } from './jwt-token-generator.service.js';

describe('JwtTokenGeneratorService', () => {
  const secret = 'x'.repeat(32);
  const jwt = new JwtService({ secret });
  const generator = new JwtTokenGeneratorService(jwt, {
    secret,
    expiresInSeconds: 1200,
  });

  it('includes the user name in the token payload', () => {
    const { accessToken } = generator.generate({
      userId: 'account-1',
      name: 'Maria Silva',
      email: 'user@email.com',
      type: UserType.COMMON,
    });

    const payload = jwt.verify(accessToken, { secret });

    expect(payload).toMatchObject({
      sub: 'account-1',
      name: 'Maria Silva',
      email: 'user@email.com',
      type: UserType.COMMON,
    });
  });
});
