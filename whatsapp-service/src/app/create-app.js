import { createServer } from 'node:http';
import { MessageService } from '../application/message-service.js';
import { SessionManager } from '../application/session-manager.js';
import { EventPublisher } from '../infrastructure/events/event-publisher.js';
import { FileSessionStore } from '../infrastructure/persistence/file-session-store.js';
import { BaileysProvider } from '../infrastructure/providers/baileys/baileys-provider.js';
import { createRouter } from '../presentation/http/router.js';

export function createApp({ config, logger, store, provider, events }) {
  const sessionStore = store ?? new FileSessionStore(config.storagePath);
  const publisher = events ?? new EventPublisher({
    eventsUrl: config.eventsUrl,
    eventsToken: config.eventsToken,
    logger,
  });
  const messaging = provider ?? new BaileysProvider(sessionStore, logger);
  const sessions = new SessionManager({
    store: sessionStore,
    provider: messaging,
    events: publisher,
    logger,
    maxSessions: config.maxSessions,
  });
  const messages = new MessageService({
    sessions,
    provider: messaging,
    events: publisher,
    logger,
  });
  const server = createServer(createRouter({ config, sessions, messages, logger }));
  return { server, sessions, messages, store: sessionStore, provider: messaging };
}
