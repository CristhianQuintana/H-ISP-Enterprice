import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations/integrations.module';
import { CommercialController } from './commercial.controller';
import { CommercialService } from './commercial.service';

@Module({
  imports: [IntegrationsModule],
  controllers: [CommercialController],
  providers: [CommercialService],
})
export class CommercialModule {}
