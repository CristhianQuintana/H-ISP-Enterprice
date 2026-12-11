import { Module } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../cache/redis.service';
import { StructuredLogger } from '../logging/structured-logger';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: HealthService,
      useFactory: (database: PrismaService, cache: RedisService, logger: StructuredLogger) =>
        new HealthService(database, cache, logger),
      inject: [PrismaService, RedisService, StructuredLogger],
    },
  ],
})
export class HealthModule {}
