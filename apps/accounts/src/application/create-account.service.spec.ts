import { Account, UserType } from '../domain/account.js';
import { CpfAlreadyInUse, EmailAlreadyInUse, InvalidLawyerOab, WeakPassword } from '../domain/errors.js';
import { FakeAccountsRepository } from '../../test/mock/fake-accounts.repository.js';
import { FakePasswordHasher } from '../../test/mock/fake-password-hasher.js';
import { CreateAccountService } from './create-account.service.js';

describe('CreateAccountService', () => {
  let createAccountService: CreateAccountService;
  let accountRepository: FakeAccountsRepository;
  let passwordHasher: FakePasswordHasher;

  const existingEmail = 'test@email.com';
  const existingCpf = '888.888.888-00';

  beforeEach(async () => {
    accountRepository = new FakeAccountsRepository();
    passwordHasher = new FakePasswordHasher();

    await accountRepository.create(
      new Account(
        'fake-account-00',
        'João Silva',
        existingEmail,
        '000000',
        existingCpf,
        UserType.COMMON,
        {},
        new Date(),
      ),
    );

    createAccountService = new CreateAccountService(accountRepository, passwordHasher);
  });

  it('should be able to create a new COMMON Account', async () => {
    const account = await createAccountService.execute({
      name: 'João Silva',
      email: 'joao@email.com',
      password: 'Senha@123',
      cpf: '000.000.000-00',
      attributes: {},
      type: UserType.COMMON,
    });

    expect(account).toBeInstanceOf(Account);
    expect(account.type).toBe(UserType.COMMON);
    expect(account.oab).toBeNull();
  });

  it('should be able to create a new LAWYER Account', async () => {
    const account = await createAccountService.execute({
      name: 'João Silva',
      email: 'joao@email.com',
      password: 'Senha@123',
      cpf: '000.000.000-00',
      attributes: { oab: 'OAB/BA 000000' },
      type: UserType.LAWYER,
    });

    expect(account).toBeInstanceOf(Account);
    expect(account.type).toBe(UserType.LAWYER);
    expect(account.oab).toBe('OAB/BA 000000');
  });

  it('should normalize the email before saving', async () => {
    const account = await createAccountService.execute({
      name: 'João Silva',
      email: '  JOAO@EMAIL.COM ',
      password: 'Senha@123',
      cpf: '000.000.000-00',
      attributes: {},
      type: UserType.COMMON,
    });

    expect(account.email).toBe('joao@email.com');
    expect(await accountRepository.findByEmail('joao@email.com')).toBeDefined();
  });

  it('should store only the password hash', async () => {
    const account = await createAccountService.execute({
      name: 'João Silva',
      email: 'joao@email.com',
      password: 'Senha@123',
      cpf: '000.000.000-00',
      attributes: {},
      type: UserType.COMMON,
    });

    expect(account.passwordHash).toBe('hashed:Senha@123');
    expect(account.passwordHash).not.toBe('Senha@123');
  });

  it('should reject a weak password with all the reasons', async () => {
    const execution = createAccountService.execute({
      name: 'João Silva',
      email: 'joao@email.com',
      password: 'fraca',
      cpf: '000.000.000-00',
      attributes: {},
      type: UserType.COMMON,
    });

    await expect(execution).rejects.toThrow(WeakPassword);
    await expect(execution).rejects.toMatchObject({
      reasons: [
        'Password must be at least 8 characters long',
        'Password must contain at least one uppercase letter',
        'Password must contain at least one number',
        'Password must contain at least one special character',
      ],
    });
    expect(await accountRepository.findByEmail('joao@email.com')).toBeUndefined();
  });

  it('should not be able to create a new Account with existing email', async () => {
    await expect(
      createAccountService.execute({
        name: 'João Silva',
        email: existingEmail,
        password: 'Senha@123',
        cpf: '000.000.000-00',
        attributes: {},
        type: UserType.COMMON,
      }),
    ).rejects.toThrow(EmailAlreadyInUse);
  });

  it('should not be able to create a new Account with existing CPF', async () => {
    await expect(
      createAccountService.execute({
        name: 'João Silva',
        email: 'joao@email.com',
        password: 'Senha@123',
        cpf: existingCpf,
        attributes: {},
        type: UserType.COMMON,
      }),
    ).rejects.toThrow(CpfAlreadyInUse);
  });

  it('should not be able to create a new LAWYER Account with no oab', async () => {
    await expect(
      createAccountService.execute({
        name: 'João Silva',
        email: 'joao@email.com',
        password: 'Senha@123',
        cpf: '000.000.000-00',
        attributes: {},
        type: UserType.LAWYER,
      }),
    ).rejects.toThrow(InvalidLawyerOab);
  });

  it('should ignore the OAB informed on a COMMON Account', async () => {
    const account = await createAccountService.execute({
      name: 'João Silva',
      email: 'joao@email.com',
      password: 'Senha@123',
      cpf: '000.000.000-00',
      attributes: { oab: 'OAB/BA 999' },
      type: UserType.COMMON,
    });

    expect(account.oab).toBeNull();
  });
});
