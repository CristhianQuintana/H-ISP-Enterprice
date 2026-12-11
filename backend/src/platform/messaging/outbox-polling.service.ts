import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { sanitizeErrorMessage } from '../../shared/kernel/sanitize-error-message';
import { StructuredLogger } from '../logging/structured-logger';
import { OutboxPublisher } from './outbox-publisher';

@Injectable()
export class OutboxPollingService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly config: AppConfigService,
    private readonly publisher: OutboxPublisher,
    private readonly logger: StructuredLogger,
  ) {}

  onModuleInit(): void {
    const outbox = this.config.values.outbox;
    if (!outbox.enabled) {
      this.logger.log('Outbox publisher is disabled.', OutboxPollingService.name);
      return;
    }

    this.timer = setInterval(() => {
      void this.publishBatch(outbox.batchSize, outbox.maxAttempts);
    }, outbox.pollIntervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async publishBatch(batchSize: number, maxAttempts: number): Promise<void> {
    try {
      await this.publisher.publishPending(batchSize, maxAttempts);
    } catch (error) {
      this.logger.error(sanitizeErrorMessage(error), undefined, OutboxPollingService.name);
    }
  }
}
