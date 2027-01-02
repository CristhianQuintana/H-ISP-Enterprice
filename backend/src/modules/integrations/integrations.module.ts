import { Module } from '@nestjs/common';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { WhatsAppEventsController } from './whatsapp-events.controller';
import { WhatsAppRuntime } from './whatsapp-runtime';

@Module({
  controllers: [IntegrationsController, WhatsAppEventsController],
  providers: [IntegrationsService, WhatsAppRuntime],
  exports: [WhatsAppRuntime, IntegrationsService],
})
export class IntegrationsModule {}
