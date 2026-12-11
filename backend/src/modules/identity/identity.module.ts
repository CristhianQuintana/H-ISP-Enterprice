import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SecurityModule } from '../../platform/security/security.module';
import { IdentityService } from './application/identity.service';
import { IdentityRepository } from './infrastructure/identity.repository';
import { LoginThrottle } from './infrastructure/login-throttle';
import { SmtpMailer } from './infrastructure/smtp-mailer';
import { IdentityController } from './presentation/identity.controller';
import { SessionGuard } from './presentation/session.guard';

@Module({
  imports: [SecurityModule],
  controllers: [IdentityController],
  providers: [
    IdentityRepository,
    SmtpMailer,
    LoginThrottle,
    IdentityService,
    SessionGuard,
    { provide: APP_GUARD, useExisting: SessionGuard },
  ],
})
export class IdentityModule {}
