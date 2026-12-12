export class EmailAlreadyInUse extends Error {
  constructor() {
    super('The given email is already being used.');
  }
}

export class CpfAlreadyInUse extends Error {
  constructor() {
    super('The given CPF is already being used.');
  }
}

export class InvalidCredentials extends Error {
  constructor() {
    super('Email e/ou senha, inválidos!');
  }
}

export class InvalidLawyerOab extends Error {
  constructor() {
    super('The given OAB is invalid.');
  }
}

export class WeakPassword extends Error {
  readonly reasons: string[];

  constructor(reasons: string[]) {
    super('Weak password');
    this.reasons = reasons;
  }
}

export class InvalidPasswordResetToken extends Error {
  constructor() {
    super('Invalid or expired password reset token');
  }
}
