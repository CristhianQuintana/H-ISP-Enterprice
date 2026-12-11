import { sanitizeErrorMessage } from '../../shared/kernel/sanitize-error-message';
import type { DependencyStatus, ReadinessReport } from './health.types';

interface DependencyProbe {
  ping(): Promise<void>;
}

interface HealthLogger {
  error(message: unknown, stack?: string, context?: string): void;
}

export class HealthService {
  constructor(
    private readonly database: DependencyProbe,
    private readonly cache: DependencyProbe,
    private readonly logger: HealthLogger,
  ) {}

  async readiness(): Promise<ReadinessReport> {
    const [database, redis] = await Promise.all([
      this.check('database', () => this.database.ping()),
      this.check('redis', () => this.cache.ping()),
    ]);

    return {
      status: database === 'up' && redis === 'up' ? 'ok' : 'unavailable',
      checks: { database, redis },
    };
  }

  private async check(name: string, probe: () => Promise<void>): Promise<DependencyStatus> {
    try {
      await probe();
      return 'up';
    } catch (error) {
      this.logger.error(
        `${name} readiness check failed: ${sanitizeErrorMessage(error)}`,
        undefined,
        HealthService.name,
      );
      return 'down';
    }
  }
}
