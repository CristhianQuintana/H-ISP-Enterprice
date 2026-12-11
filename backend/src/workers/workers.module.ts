import { Module } from '@nestjs/common';
import { MessagingModule } from '../platform/messaging/messaging.module';

@Module({
  imports: [MessagingModule],
})
export class WorkersModule {}
