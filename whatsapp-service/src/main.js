import { loadEnv } from './config/env.js';
import { createLogger } from './infrastructure/logging/logger.js';
import { createApp } from './app/create-app.js';
import { bindLifecycle } from './app/lifecycle.js';

const config = loadEnv();
const logger = createLogger(config.logLevel);
const app = createApp({ config, logger });
await app.store.ensureRoot();
await app.sessions.restore();
await bindLifecycle({
  server: app.server,
  sessions: app.sessions,
  logger,
  host: config.host,
  port: config.port,
});
