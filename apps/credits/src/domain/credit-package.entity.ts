export class CreditPackage {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly creditAmount: number,
    public readonly pricePerCredit: number,
    public readonly benefits: string,
  ) {}

  totalPrice(): number {
    return this.creditAmount * this.pricePerCredit;
  }
}
