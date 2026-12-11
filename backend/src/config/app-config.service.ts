import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from './config.types';

@Injectable()
export class AppConfigService {
  readonly values: AppConfig;

  constructor(configService: ConfigService) {
    const values = configService.get<AppConfig>('app');
    if (!values) {
      throw new Error('Application configuration is not available.');
    }
    this.values = values;
  }
}
