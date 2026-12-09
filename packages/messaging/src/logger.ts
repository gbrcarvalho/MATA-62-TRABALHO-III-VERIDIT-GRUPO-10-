/**
 * Logger mínimo aceito pelos adaptadores de fila. `console` satisfaz a
 * interface; testes podem injetar um fake.
 */
export type EmailQueueLogger = {
  warn(message: string): void;
  error?(message: string): void;
};
