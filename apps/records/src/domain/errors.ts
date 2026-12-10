export class RecordNotFound extends Error {
  constructor(recordId: string) {
    super(`Registro não encontrado: ${recordId}`);
    this.name = 'RecordNotFound';
  }
}

export class RecordsStoreUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecordsStoreUnavailable';
  }
}

export class InvalidRecordsQuery extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRecordsQuery';
  }
}
