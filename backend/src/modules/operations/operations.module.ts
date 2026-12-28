import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { TechnicalFollowUpService } from './technical-follow-up.service';
import { WorkTasksService } from './work-tasks.service';

@Module({
  controllers: [OperationsController, CatalogController],
  providers: [OperationsService, CatalogService, WorkTasksService, TechnicalFollowUpService],
  exports: [OperationsService, CatalogService, WorkTasksService, TechnicalFollowUpService],
})
export class OperationsModule {}
