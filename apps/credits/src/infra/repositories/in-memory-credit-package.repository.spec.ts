import { InMemoryCreditPackageRepository } from './in-memory-credit-package.repository.js';

describe('InMemoryCreditPackageRepository', () => {
  let repo: InMemoryCreditPackageRepository;

  beforeEach(() => {
    repo = new InMemoryCreditPackageRepository();
  });

  it('findAll retorna 3 pacotes', async () => {
    const packages = await repo.findAll();
    expect(packages).toHaveLength(3);
  });

  it('findAll retorna pacotes com os campos corretos', async () => {
    const packages = await repo.findAll();
    const names = packages.map((p) => p.name);
    expect(names).toContain('Básico');
    expect(names).toContain('Médio');
    expect(names).toContain('Premium');
  });

  it('findById retorna o pacote correto', async () => {
    const pkg = await repo.findById('pkg-basic');
    expect(pkg).not.toBeNull();
    expect(pkg!.name).toBe('Básico');
    expect(pkg!.creditAmount).toBe(10);
  });

  it('findById retorna null para id inexistente', async () => {
    const pkg = await repo.findById('nao-existe');
    expect(pkg).toBeNull();
  });

  it('totalPrice calcula corretamente', async () => {
    const pkg = await repo.findById('pkg-basic');
    expect(pkg!.totalPrice()).toBe(5000);
  });
});
