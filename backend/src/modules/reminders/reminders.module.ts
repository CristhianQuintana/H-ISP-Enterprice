import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations/integrations.module';
import { RemindersController } from './reminders.controller';
import { RemindersDispatcher } from './reminders.dispatcher';
import { RemindersService } from './reminders.service';
import { WhatsAppSender } from './whatsapp-sender';

@Module({
  imports: [IntegrationsModule],
  controllers: [RemindersController],
  providers: [RemindersService, RemindersDispatcher, WhatsAppSender],
})
export class RemindersModule {}
