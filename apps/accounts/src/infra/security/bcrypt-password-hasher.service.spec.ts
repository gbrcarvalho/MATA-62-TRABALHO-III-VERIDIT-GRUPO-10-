import { BcryptPasswordHasher } from './bcrypt-password-hasher.service.js';

describe('BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher();
  const password = 'Senha@123';

  it('gera um hash diferente da senha original', async () => {
    const passwordHash = await hasher.hash(password);

    expect(passwordHash).not.toBe(password);
    expect(passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('reconhece a senha correta', async () => {
    const passwordHash = await hasher.hash(password);

    await expect(hasher.compare(password, passwordHash)).resolves.toBe(true);
  });

  it('rejeita uma senha incorreta', async () => {
    const passwordHash = await hasher.hash(password);

    await expect(hasher.compare('Senha@124', passwordHash)).resolves.toBe(false);
  });

  it('gera hashes diferentes para a mesma senha (salt aleatório)', async () => {
    const first = await hasher.hash(password);
    const second = await hasher.hash(password);

    expect(first).not.toBe(second);
  });
});
