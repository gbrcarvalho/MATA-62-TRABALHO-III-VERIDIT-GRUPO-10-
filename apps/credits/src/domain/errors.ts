export class PackageNotFound extends Error {
  constructor(packageId: string) {
    super(`Pacote de créditos não encontrado: ${packageId}`);
    this.name = 'PackageNotFound';
  }
}

export class InvalidBillingData extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBillingData';
  }
}

export class PurchaseNotFound extends Error {
  constructor(ref: string) {
    super(`Compra não encontrada: ${ref}`);
    this.name = 'PurchaseNotFound';
  }
}

export class InsufficientCredits extends Error {
  constructor() {
    super('Saldo de créditos insuficiente');
    this.name = 'InsufficientCredits';
  }
}

export class ReservationNotFound extends Error {
  constructor(id: string) {
    super(`Reserva não encontrada: ${id}`);
    this.name = 'ReservationNotFound';
  }
}

export class ReservationAlreadySettled extends Error {
  constructor(id: string) {
    super(`Reserva já liquidada: ${id}`);
    this.name = 'ReservationAlreadySettled';
  }
}
