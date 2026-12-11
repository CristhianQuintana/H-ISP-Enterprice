import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { QueueModule } from '../queue/queue.module';
import { BullMqIntegrationEventBus } from './bullmq-integration-event-bus';
import { OutboxPollingService } from './outbox-polling.service';
import { OutboxPublisher } from './outbox-publisher';
import { PrismaOutboxStore } from './prisma-outbox.store';

@Module({
  imports: [DatabaseModule, QueueModule],
  providers: [
    PrismaOutboxStore,
    BullMqIntegrationEventBus,
    {
      provide: OutboxPublisher,
      useFactory: (store: PrismaOutboxStore, bus: BullMqIntegrationEventBus) =>
        new OutboxPublisher(store, bus),
      inject: [PrismaOutboxStore, BullMqIntegrationEventBus],
    },
    OutboxPollingService,
  ],
})
export class MessagingModule {}
