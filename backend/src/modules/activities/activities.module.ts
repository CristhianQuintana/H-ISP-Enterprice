import { Module } from '@nestjs/common';
import { SmtpMailer } from '../identity/infrastructure/smtp-mailer';
import { ActivitiesController } from './activities.controller';
import { ActivitiesDispatcher } from './activities.dispatcher';
import { ActivitiesService } from './activities.service';

@Module({
  controllers: [ActivitiesController],
  providers: [ActivitiesService, ActivitiesDispatcher, SmtpMailer],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
