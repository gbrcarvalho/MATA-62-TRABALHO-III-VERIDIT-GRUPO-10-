import { CreditPackage } from '../credit-package.entity.js';

export abstract class CreditPackageRepository {
  abstract findAll(): Promise<CreditPackage[]>;
  abstract findById(id: string): Promise<CreditPackage | null>;
}
