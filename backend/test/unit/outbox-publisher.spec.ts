import { OutboxPublisher } from '../../src/platform/messaging/outbox-publisher';
import type {
  IntegrationEventBus,
  OutboxMessage,
  OutboxStore,
} from '../../src/platform/messaging/outbox.ports';

function message(id: string): OutboxMessage {
  return {
    id,
    aggregateType: 'identity.user',
    aggregateId: '6d9f5c3e-1c2b-4a7e-9f0d-123456789abc',
    eventType: 'identity.user-created',
    eventVersion: 1,
    payload: { userId: '6d9f5c3e-1c2b-4a7e-9f0d-123456789abc' },
    occurredAt: new Date('2026-12-10T12:00:00.000Z'),
  };
}

describe('OutboxPublisher', () => {
  it('publishes claimed messages and marks them as published', async () => {
    const stored = [message('event-1'), message('event-2')];
    const published: string[] = [];
    const marked: string[] = [];
    const store: OutboxStore = {
      claimPending: jest.fn().mockResolvedValue(stored),
      markPublished: jest.fn(async (id: string) => {
        marked.push(id);
      }),
      markFailed: jest.fn(),
    };
    const bus: IntegrationEventBus = {
      publish: jest.fn(async (event: OutboxMessage) => {
        published.push(event.id);
      }),
    };

    const count = await new OutboxPublisher(store, bus).publishPending(20, 10);

    expect(count).toBe(2);
    expect(published).toEqual(['event-1', 'event-2']);
    expect(marked).toEqual(['event-1', 'event-2']);
  });

  it('keeps a failed delivery unpublished and redacts credentials', async () => {
    const failed: Array<{ id: string; error: string }> = [];
    const store: OutboxStore = {
      claimPending: jest.fn().mockResolvedValue([message('event-1')]),
      markPublished: jest.fn(),
      markFailed: jest.fn(async (id: string, error: string) => {
        failed.push({ id, error });
      }),
    };
    const bus: IntegrationEventBus = {
      publish: jest
        .fn()
        .mockRejectedValue(new Error('redis://:cache-password@127.0.0.1:6379 refused')),
    };

    const count = await new OutboxPublisher(store, bus).publishPending(10, 5);

    expect(count).toBe(0);
    expect(store.markPublished).not.toHaveBeenCalled();
    expect(failed[0]?.id).toBe('event-1');
    expect(failed[0]?.error).not.toContain('cache-password');
  });
});
