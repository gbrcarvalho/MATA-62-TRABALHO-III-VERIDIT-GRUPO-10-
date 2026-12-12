import { CreditPackage } from '../../domain/credit-package.entity.js';
import { CreditPackageRepository } from '../../domain/ports/credit-package.repository.js';

const SEED_PACKAGES: CreditPackage[] = [
  new CreditPackage(
    'pkg-basic',
    'Básico',
    10,
    500,
    'Pacote básico com 10 créditos. Ideal para uso eventual.',
  ),
  new CreditPackage(
    'pkg-medium',
    'Médio',
    30,
    400,
    'Pacote médio com 30 créditos. Melhor custo-benefício para uso regular.',
  ),
  new CreditPackage(
    'pkg-premium',
    'Premium',
    100,
    300,
    'Pacote premium com 100 créditos. Maior desconto por crédito para uso intensivo.',
  ),
];

export class InMemoryCreditPackageRepository extends CreditPackageRepository {
  private readonly packages: CreditPackage[] = [...SEED_PACKAGES];

  async findAll(): Promise<CreditPackage[]> {
    return [...this.packages];
  }

  async findById(id: string): Promise<CreditPackage | null> {
    return this.packages.find((p) => p.id === id) ?? null;
  }
}
