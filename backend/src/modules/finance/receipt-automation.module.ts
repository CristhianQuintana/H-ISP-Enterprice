import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations/integrations.module';
import { ReceiptAutomationController } from './receipt-automation.controller';
import { ReceiptAutomationDispatcher } from './receipt-automation.dispatcher';
import { ReceiptAutomationService } from './receipt-automation.service';

@Module({
  imports: [IntegrationsModule],
  controllers: [ReceiptAutomationController],
  providers: [ReceiptAutomationService, ReceiptAutomationDispatcher],
  exports: [ReceiptAutomationService],
})
export class ReceiptAutomationModule {}
