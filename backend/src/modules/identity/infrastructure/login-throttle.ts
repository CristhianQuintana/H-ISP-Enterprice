import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../platform/cache/redis.service';

const WINDOW_SECONDS = 15 * 60;

@Injectable()
export class LoginThrottle {
  constructor(private readonly redis: RedisService) {}

  async noteFailure(email: string, ipAddress: string): Promise<void> {
    const subject = createHash('sha256').update(email).digest('hex');
    const subjectCount = await this.redis.incrementWindow(`auth:fail:subject:${subject}`, WINDOW_SECONDS);
    const ipCount = await this.redis.incrementWindow(`auth:fail:ip:${ipAddress}`, WINDOW_SECONDS);
    const delayMs = Math.min(Math.max(subjectCount, ipCount, 1) * 200, 2_000);
    if (delayMs > 200) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
