import { MessageConsumer } from './domain/ports/message-consumer.js';
import { FilesystemMessageConsumer } from './infra/consumers/filesystem-message-consumer.js';
import { MockMessageConsumer } from './infra/consumers/mock-message-consumer.js';
import { RabbitMQConsumer } from './infra/consumers/rabbitmq-message-consumer.js';
import { selectMessageConsumer } from './notifications.module.js';

describe('selectMessageConsumer', () => {
  it.each([
    ['rabbitmq', RabbitMQConsumer],
    ['filesystem', FilesystemMessageConsumer],
    ['memory', MockMessageConsumer],
  ] as const)('seleciona o consumer de %s', (provider, expected) => {
    expect(selectMessageConsumer(provider)).toEqual({
      provide: MessageConsumer,
      useClass: expected,
    });
  });
});
