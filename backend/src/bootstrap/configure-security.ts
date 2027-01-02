import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { AppConfig } from '../config/config.types';

export async function configureSecurity(
  app: NestFastifyApplication,
  config: AppConfig,
): Promise<void> {
  const fastify = app.getHttpAdapter().getInstance();
  const apiRoot = `/${config.apiPrefix}/${config.apiVersion}`;
  const healthPrefix = `${apiRoot}/health`;
  const sessionPath = `${apiRoot}/auth/session`;

  await fastify.register(helmet, {
    contentSecurityPolicy: false,
    hsts: config.nodeEnv === 'production' ? { maxAge: 15_552_000, includeSubDomains: true } : false,
  });

  await fastify.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowSeconds * 1_000,
    allowList: (request) => {
      const path = request.url.split('?')[0] ?? '';
      return path.startsWith(healthPrefix) || path === sessionPath;
    },
  });

  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token', 'x-csrf-token', 'X-Hisp-Client', 'x-hisp-client'],
  });
}
