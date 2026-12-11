import 'reflect-metadata';
import { config as loadEnvFile } from 'dotenv';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { StructuredLogger } from './platform/logging/structured-logger';
import { WorkerAppModule } from './worker-app.module';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const app = await NestFactory.createApplicationContext(WorkerAppModule, {
    bufferLogs: true,
  });
  app.enableShutdownHooks();
  const logger = app.get(StructuredLogger);
  app.useLogger(logger);
  await writeFile(join(tmpdir(), 'hisp-worker-ready'), new Date().toISOString(), 'utf8');
  logger.log('Worker process is ready.', 'Bootstrap');
}

void bootstrap();
