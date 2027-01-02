import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CacheModule } from './platform/cache/cache.module';
import { DatabaseModule } from './platform/database/database.module';
import { HealthModule } from './platform/health/health.module';
import { LoggingModule } from './platform/logging/logging.module';
import { SecurityModule } from './platform/security/security.module';
import { CommercialModule } from './modules/commercial/commercial.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { ContractualModule } from './modules/contractual/contractual.module';
import { FinanceModule } from './modules/finance/finance.module';
import { IdentityModule } from './modules/identity/identity.module';
import { OperationsModule } from './modules/operations/operations.module';
import { PersonnelModule } from './modules/personnel/personnel.module';
import { WarehouseModule } from './modules/warehouse/warehouse.module';
import { InfrastructureModule } from './modules/infrastructure/infrastructure.module';
import { ActivitiesModule } from './modules/activities/activities.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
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
    PersonnelModule,
    CommercialModule,
    RemindersModule,
    ContractualModule,
    OperationsModule,
    FinanceModule,
    WarehouseModule,
    InfrastructureModule,
    ActivitiesModule,
    NotificationsModule,
    IntegrationsModule,
  ],
})
export class AppModule {}

