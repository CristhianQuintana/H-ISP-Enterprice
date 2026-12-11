import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import Redis, { type RedisOptions } from 'ioredis';
import { AppConfigService } from '../../config/app-config.service';
import { sanitizeErrorMessage } from '../../shared/kernel/sanitize-error-message';
import { redisOptionsFromUrl } from './redis-options';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly client: Redis;

  constructor(config: AppConfigService) {
    this.client = new Redis(redisOptionsFromUrl(config.values.redisUrl, false) as RedisOptions);
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      await this.ping();
    } catch (error) {
      // Driver errors can include the connection string, so the raw cause is not retained.
      // eslint-disable-next-line preserve-caught-error
      throw new Error(`Redis connection failed: ${sanitizeErrorMessage(error)}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'end') {
      return;
    }
    await this.client.quit();
  }

  async ping(): Promise<void> {
    const result = await this.client.ping();
    if (result !== 'PONG') {
      throw new Error('Redis ping failed.');
    }
  }

  async incrementWindow(key: string, windowSeconds: number): Promise<number> {
    const count = await this.client.incr(key);
    if (count === 1) {
      await this.client.expire(key, windowSeconds);
    }
    return count;
  }
}
