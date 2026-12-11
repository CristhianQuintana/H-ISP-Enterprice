import 'reflect-metadata';
import { config as loadEnvFile } from 'dotenv';
import type { IncomingMessage } from 'node:http';
import type { Http2ServerRequest } from 'node:http2';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap/configure-app';
import { parseAppConfig } from './config/env.validation';
import { StructuredLogger } from './platform/logging/structured-logger';
import { resolveCorrelationId } from './shared/kernel/correlation';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const env = parseAppConfig(process.env);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: env.trustProxy,
      bodyLimit: 1_048_576,
      genReqId: (request: IncomingMessage | Http2ServerRequest) =>
        resolveCorrelationId(request.headers['x-request-id']),
    }),
    { bufferLogs: true },
  );

  const logger = app.get(StructuredLogger);
  app.useLogger(logger);
  await configureApp(app, env);
  await app.listen(env.port, '0.0.0.0');
  logger.log(`API listening on port ${env.port}.`, 'Bootstrap');
}

void bootstrap();
