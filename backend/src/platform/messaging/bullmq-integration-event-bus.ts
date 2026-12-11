import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { INTEGRATION_EVENTS_QUEUE } from '../queue/queue.constants';
import type { IntegrationEventBus, OutboxMessage } from './outbox.ports';

@Injectable()
export class BullMqIntegrationEventBus implements IntegrationEventBus {
  constructor(
    @InjectQueue(INTEGRATION_EVENTS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async publish(message: OutboxMessage): Promise<void> {
    try {
      await this.queue.add(
        'integration-event',
        {
          id: message.id,
          type: message.eventType,
          version: message.eventVersion,
          aggregateType: message.aggregateType,
          aggregateId: message.aggregateId,
          occurredAt: message.occurredAt.toISOString(),
          payload: message.payload,
        },
        {
          jobId: message.id,
          attempts: 5,
          backoff: { type: 'exponential', delay: 2_000 },
          removeOnComplete: { count: 1_000 },
          removeOnFail: { count: 5_000 },
        },
      );
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('already exists')) {
        return;
      }
      throw error;
    }
  }
}
