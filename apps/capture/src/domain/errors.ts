export class CaptureNotFound extends Error {
  constructor(id: string) {
    super(`Captura não encontrada: ${id}`);
    this.name = 'CaptureNotFound';
  }
}

export class ArtifactNotFound extends Error {
  constructor(id: string) {
    super(`Artefato não encontrado para a captura: ${id}`);
    this.name = 'ArtifactNotFound';
  }
}

export class InvalidCaptureTransition extends Error {
  constructor(from: string, to: string) {
    super(`Transição de captura inválida: ${from} → ${to}`);
    this.name = 'InvalidCaptureTransition';
  }
}

export class InvalidCaptureUrl extends Error {
  constructor(url: string, reason?: string) {
    super(
      reason ? `URL de captura inválida: ${url} (${reason})` : `URL de captura inválida: ${url}`,
    );
    this.name = 'InvalidCaptureUrl';
  }
}

export class InvalidCaptureRequest extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCaptureRequest';
  }
}

export class InsufficientCredits extends Error {
  constructor() {
    super('Saldo de créditos insuficiente');
    this.name = 'InsufficientCredits';
  }
}

export class CreditsUnavailable extends Error {
  constructor(message = 'Serviço de Créditos indisponível') {
    super(message);
    this.name = 'CreditsUnavailable';
  }
}

export class CreditReservationNotFound extends Error {
  constructor(reservationId: string) {
    super(`Reserva de crédito não encontrada: ${reservationId}`);
    this.name = 'CreditReservationNotFound';
  }
}

export class CreditReservationAlreadySettled extends Error {
  constructor(reservationId: string) {
    super(`Reserva de crédito já liquidada: ${reservationId}`);
    this.name = 'CreditReservationAlreadySettled';
  }
}

export class RecordsUnavailable extends Error {
  constructor(message = 'Serviço de Registros indisponível') {
    super(message);
    this.name = 'RecordsUnavailable';
  }
}

export class CaptureEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CaptureEngineError';
  }
}

export class IntegritySealError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IntegritySealError';
  }
}

export class ArtifactStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactStorageError';
  }
}

export class ArtifactAlreadyExists extends ArtifactStorageError {
  constructor(name: string) {
    super(`Artefato já existe com conteúdo diferente: ${name}`);
    this.name = 'ArtifactAlreadyExists';
  }
}

export class CaptureSessionNotFound extends Error {
  constructor(id: string) {
    super(`Sessão interativa não está aberta para a captura: ${id}`);
    this.name = 'CaptureSessionNotFound';
  }
}

export class EmptyCapture extends Error {
  constructor(id: string) {
    super(`Captura sem artefatos para concluir: ${id}`);
    this.name = 'EmptyCapture';
  }
}

export class InvalidRecordingTransition extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRecordingTransition';
  }
}
