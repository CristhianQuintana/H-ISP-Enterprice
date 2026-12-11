import { HealthService } from '../../src/platform/health/health.service';

describe('HealthService', () => {
  const logger = { error: jest.fn() };

  it('reports ready only when database and redis respond', async () => {
    const database = { ping: jest.fn().mockResolvedValue(undefined) };
    const cache = { ping: jest.fn().mockResolvedValue(undefined) };

    await expect(new HealthService(database, cache, logger).readiness()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
  });

  it('reports unavailable without exposing the dependency error', async () => {
    const database = {
      ping: jest
        .fn()
        .mockRejectedValue(new Error('postgresql://db-user:db-password@127.0.0.1/hisp')),
    };
    const cache = { ping: jest.fn().mockResolvedValue(undefined) };

    const report = await new HealthService(database, cache, logger).readiness();

    expect(report).toEqual({
      status: 'unavailable',
      checks: { database: 'down', redis: 'up' },
    });
    expect(JSON.stringify(report)).not.toContain('db-password');
  });
});
