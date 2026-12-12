import { BcryptPasswordHasher } from '../security/bcrypt-password-hasher.service.js';
import { JsonAccountRepository } from './json-account.repository.js';

describe('JsonAccountRepository', () => {
  let repository: JsonAccountRepository;

  beforeEach(async () => {
    repository = new JsonAccountRepository();
    await repository.onModuleInit();
  });

  it('carrega o seed com createdAt como Date e oab ausente normalizada para null', async () => {
    const account = await repository.findByEmail('joao@example.com');

    expect(account).toBeDefined();
    expect(account?.createdAt).toBeInstanceOf(Date);
    expect(account?.oab).toBeNull();
  });

  it('carrega a OAB das contas LAWYER', async () => {
    const account = await repository.findByEmail('maria@example.com');

    expect(account?.oab).toBe('OAB/XX 000.000');
  });

  it('mantém a senha de demonstração 000000 válida com o hash bcrypt do seed', async () => {
    const account = await repository.findByEmail('joao@example.com');
    const hasher = new BcryptPasswordHasher();

    await expect(hasher.compare('000000', account!.passwordHash)).resolves.toBe(true);
  });
});
