import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import type { OutboxMessage, OutboxStore } from './outbox.ports';

interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  event_version: number;
  payload: Prisma.JsonValue;
  occurred_at: Date;
}

@Injectable()
export class PrismaOutboxStore implements OutboxStore {
  constructor(private readonly prisma: PrismaService) {}

  async claimPending(limit: number, maxAttempts: number): Promise<OutboxMessage[]> {
    const rows = await this.prisma.$transaction(
      (tx) =>
        tx.$queryRaw<OutboxRow[]>`
        WITH claimed AS (
          SELECT id
          FROM outbox_events
          WHERE published_at IS NULL
            AND attempt_count < ${maxAttempts}
          ORDER BY occurred_at
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE outbox_events AS event
        SET attempt_count = event.attempt_count + 1
        FROM claimed
        WHERE event.id = claimed.id
        RETURNING
          event.id,
          event.aggregate_type,
          event.aggregate_id,
          event.event_type,
          event.event_version,
          event.payload,
          event.occurred_at
      `,
    );

    return rows.map((row) => ({
      id: row.id,
      aggregateType: row.aggregate_type,
      aggregateId: row.aggregate_id,
      eventType: row.event_type,
      eventVersion: row.event_version,
      payload: row.payload,
      occurredAt: row.occurred_at,
    }));
  }

  async markPublished(id: string): Promise<void> {
    await this.prisma.outboxEvent.update({
      where: { id },
      data: {
        publishedAt: new Date(),
        lastError: null,
      },
    });
  }

  async markFailed(id: string, error: string): Promise<void> {
    await this.prisma.outboxEvent.update({
      where: { id },
      data: {
        lastError: error.slice(0, 500),
      },
    });
  }
}
