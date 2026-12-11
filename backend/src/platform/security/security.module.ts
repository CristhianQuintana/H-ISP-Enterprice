import { Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { PasswordHasher } from './password-hasher';

@Module({
  providers: [
    {
      provide: PasswordHasher,
      useFactory: (config: AppConfigService) => new PasswordHasher(config.values.argon2),
      inject: [AppConfigService],
    },
  ],
  exports: [PasswordHasher],
})
export class SecurityModule {}
