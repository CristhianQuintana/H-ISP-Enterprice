import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CacheModule } from './platform/cache/cache.module';
import { DatabaseModule } from './platform/database/database.module';
import { LoggingModule } from './platform/logging/logging.module';
import { WorkersModule } from './workers/workers.module';

@Module({
  imports: [AppConfigModule, LoggingModule, DatabaseModule, CacheModule, WorkersModule],
})
export class WorkerAppModule {}
