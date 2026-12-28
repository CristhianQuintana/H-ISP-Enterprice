import { Module } from '@nestjs/common';
import { ContractualController } from './contractual.controller';
import { ContractualService } from './contractual.service';
import { FollowUpService } from './follow-up.service';
import { ProcessService } from './process.service';

@Module({
  controllers: [ContractualController],
  providers: [ContractualService, FollowUpService, ProcessService],
  exports: [ContractualService, FollowUpService, ProcessService],
})
export class ContractualModule {}
