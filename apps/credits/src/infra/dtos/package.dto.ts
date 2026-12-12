import { CreditPackage } from '../../domain/credit-package.entity.js';

export class PackageDto {
  id: string;
  name: string;
  creditAmount: number;
  pricePerCredit: number;
  totalPrice: number;
  benefits: string;

  static fromEntity(pkg: CreditPackage): PackageDto {
    const dto = new PackageDto();
    dto.id = pkg.id;
    dto.name = pkg.name;
    dto.creditAmount = pkg.creditAmount;
    dto.pricePerCredit = pkg.pricePerCredit;
    dto.totalPrice = pkg.totalPrice();
    dto.benefits = pkg.benefits;
    return dto;
  }
}
