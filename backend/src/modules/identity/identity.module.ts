import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SecurityModule } from '../../platform/security/security.module';
import { ExecutiveDashboardService } from './application/executive-dashboard.service';
import { FormDraftService } from './application/form-draft.service';
import { IdentityService } from './application/identity.service';
import { UserAccessService } from './application/user-access.service';
import { MobileAccessService } from './application/mobile-access.service';
import { IdentityRepository } from './infrastructure/identity.repository';
import { OrganizationalAreasService } from './application/organizational-areas.service';
import { LoginThrottle } from './infrastructure/login-throttle';
import { SmtpMailer } from './infrastructure/smtp-mailer';
import { IdentityController } from './presentation/identity.controller';
import { MobileAccessController } from './presentation/mobile-access.controller';
import { OrganizationalAreasController } from './presentation/organizational-areas.controller';
import { SessionGuard } from './presentation/session.guard';
import { UserAccessController } from './presentation/user-access.controller';

@Module({
  imports: [SecurityModule],
  controllers: [IdentityController, MobileAccessController, UserAccessController, OrganizationalAreasController],
  providers: [
    IdentityRepository,
    OrganizationalAreasService,
    SmtpMailer,
    LoginThrottle,
    IdentityService,
    UserAccessService,
    FormDraftService,
    ExecutiveDashboardService,
    MobileAccessService,
    SessionGuard,
    { provide: APP_GUARD, useExisting: SessionGuard },
  ],
})
export class IdentityModule {}
