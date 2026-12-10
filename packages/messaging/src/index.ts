// Adaptadores de fila de e-mail compartilhados (ADR-012).
export * from './config/email-queue.config.js';
export * from './domain/email-queue-publisher.js';
export * from './infra/filesystem/email-queue-spool.js';
export * from './infra/filesystem/filesystem-email-queue.publisher.js';
export * from './infra/in-memory-email-queue-publisher.js';
export * from './infra/rabbitmq/email-queue-topology.js';
export * from './infra/rabbitmq/rabbitmq-email-queue.publisher.js';
export * from './logger.js';
