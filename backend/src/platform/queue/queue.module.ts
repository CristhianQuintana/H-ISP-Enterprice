import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { redisOptionsFromUrl } from '../cache/redis-options';
import { INTEGRATION_EVENTS_QUEUE } from './queue.constants';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: redisOptionsFromUrl(config.values.redisUrl, true),
      }),
    }),
    BullModule.registerQueue({
      name: INTEGRATION_EVENTS_QUEUE,
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
