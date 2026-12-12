import { Account, UserType } from '../domain/account.js';
import { InvalidCredentials } from '../domain/errors.js';
import { FakeAccountsRepository } from '../../test/mock/fake-accounts.repository.js';
import { FakePasswordHasher } from '../../test/mock/fake-password-hasher.js';
import { FakeTokenGenerator } from '../../test/mock/fake-token-generator.js';
import { LoginService } from './login.service.js';

describe('LoginService', () => {
  let loginService: LoginService;
  let accountRepository: FakeAccountsRepository;
  let tokenGenerator: FakeTokenGenerator;

  const existingAccount = new Account(
    'account-1',
    'Maria Silva',
    'user@email.com',
    'hashed:0918273645',
    '123.456.789-09',
    UserType.COMMON,
    {},
    new Date(),
  );

  beforeEach(async () => {
    accountRepository = new FakeAccountsRepository();
    tokenGenerator = new FakeTokenGenerator();

    await accountRepository.create(existingAccount);

    loginService = new LoginService(accountRepository, new FakePasswordHasher(), tokenGenerator);
  });

  it('should return the token, expiration and account when login succeeds', async () => {
    const result = await loginService.execute({
      email: 'user@email.com',
      password: '0918273645',
    });

    expect(result.tokenType).toBe('Bearer');
    expect(result.accessToken).toBe('access-token-for-account-1');
    expect(result.expiresIn).toBe(1200);
    expect(result.account).toBe(existingAccount);
  });

  it('should normalize the email before looking up the account', async () => {
    const result = await loginService.execute({
      email: '  USER@EMAIL.COM ',
      password: '0918273645',
    });

    expect(result.account.email).toBe('user@email.com');
  });

  it('should throw InvalidCredentials when the password is wrong', async () => {
    await expect(
      loginService.execute({ email: 'user@email.com', password: 'wrong' }),
    ).rejects.toThrow(InvalidCredentials);
  });

  it('should throw InvalidCredentials when the email does not exist', async () => {
    await expect(
      loginService.execute({ email: 'nobody@email.com', password: '0918273645' }),
    ).rejects.toThrow(InvalidCredentials);
  });

  it('should not generate a token when credentials are invalid', async () => {
    await expect(
      loginService.execute({ email: 'user@email.com', password: 'wrong' }),
    ).rejects.toThrow(InvalidCredentials);

    expect(tokenGenerator.lastGenerationData).toBeUndefined();
  });
});
