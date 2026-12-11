import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CacheModule } from './platform/cache/cache.module';
import { DatabaseModule } from './platform/database/database.module';
import { HealthModule } from './platform/health/health.module';
import { LoggingModule } from './platform/logging/logging.module';
import { SecurityModule } from './platform/security/security.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ErrorsModule } from './shared/errors/errors.module';

@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    ErrorsModule,
    DatabaseModule,
    CacheModule,
    SecurityModule,
    HealthModule,
    IdentityModule,
  ],
})
export class AppModule {}
