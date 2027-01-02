import { randomUUID } from 'node:crypto';
import { SCHEMA_VERSION } from '../../config/constants.js';

export class EventPublisher {
  constructor({ eventsUrl, eventsToken, logger }) {
    this.eventsUrl = eventsUrl;
    this.eventsToken = eventsToken;
    this.logger = logger;
  }

  envelope(type, sessionId, payload) {
    return {
      eventId: randomUUID(),
      type,
      sessionId,
      occurredAt: new Date().toISOString(),
      schemaVersion: SCHEMA_VERSION,
      payload,
    };
  }

  async publish(type, sessionId, payload) {
    const event = this.envelope(type, sessionId, payload);
    if (!this.eventsUrl) return event;
    try {
      const response = await fetch(this.eventsUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.eventsToken}`,
          'x-correlation-id': event.eventId,
        },
        body: JSON.stringify(event),
      });
      if (!response.ok) {
        this.logger.warn('NestJS rechazó un evento interno de WhatsApp.', {
          sessionId,
          type,
          status: response.status,
        });
      }
    } catch (error) {
      this.logger.warn('No se pudo entregar un evento interno de WhatsApp.', {
        sessionId,
        type,
        error: error instanceof Error ? error.message : 'error',
      });
    }
    return event;
  }
}
