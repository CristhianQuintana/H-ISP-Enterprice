export interface OutboxMessage {
  id: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  eventVersion: number;
  payload: unknown;
  occurredAt: Date;
}

export interface OutboxStore {
  claimPending(limit: number, maxAttempts: number): Promise<OutboxMessage[]>;
  markPublished(id: string): Promise<void>;
  markFailed(id: string, error: string): Promise<void>;
}

export interface IntegrationEventBus {
  publish(message: OutboxMessage): Promise<void>;
}
