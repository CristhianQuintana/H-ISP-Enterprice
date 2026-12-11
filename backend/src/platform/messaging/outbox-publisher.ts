import { sanitizeErrorMessage } from '../../shared/kernel/sanitize-error-message';
import type { IntegrationEventBus, OutboxStore } from './outbox.ports';

export class OutboxPublisher {
  constructor(
    private readonly store: OutboxStore,
    private readonly bus: IntegrationEventBus,
  ) {}

  async publishPending(limit: number, maxAttempts: number): Promise<number> {
    const batch = await this.store.claimPending(limit, maxAttempts);
    let published = 0;

    for (const message of batch) {
      try {
        await this.bus.publish(message);
        await this.store.markPublished(message.id);
        published += 1;
      } catch (error) {
        await this.store.markFailed(message.id, sanitizeErrorMessage(error));
      }
    }

    return published;
  }
}
