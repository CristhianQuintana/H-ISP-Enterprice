import { Module } from '@nestjs/common';
import { ActivitiesModule } from '../modules/activities/activities.module';
import { MessagingModule } from '../platform/messaging/messaging.module';

@Module({
  imports: [MessagingModule, ActivitiesModule],
})
export class WorkersModule {}
