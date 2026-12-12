import { Injectable } from '@nestjs/common';
import { CreditPackageRepository } from '../domain/ports/credit-package.repository.js';
import { CreditPackage } from '../domain/credit-package.entity.js';

@Injectable()
export class ListPackagesService {
  constructor(private readonly packages: CreditPackageRepository) {}

  async execute(): Promise<CreditPackage[]> {
    return this.packages.findAll();
  }
}
