import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../src/app/create-app.js';
import { createLogger } from '../../src/infrastructure/logging/logger.js';
import { FakeProvider } from '../helpers/fake-provider.js';
import { MemoryStore } from '../helpers/memory-store.js';

const TOKEN = 'local-test-token-01';

describe('internal HTTP API', () => {
  let server;
  let baseUrl;

  before(async () => {
    const store = new MemoryStore();
    await store.ensureSession('whatsapp-01');
    const app = createApp({
      config: {
        token: TOKEN,
        maxSessions: 4,
        storagePath: './storage',
        eventsUrl: '',
        eventsToken: TOKEN,
      },
      logger: createLogger('fatal'),
      store,
      provider: new FakeProvider(),
      events: { publish: async () => undefined },
    });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('exposes health without a token', async () => {
    const response = await fetch(`${baseUrl}/internal/v1/health`);
    assert.equal(response.status, 200);
  });

  it('rejects a request without a token', async () => {
    const response = await fetch(`${baseUrl}/internal/v1/sessions/whatsapp-01/status`);
    assert.equal(response.status, 401);
  });

  it('rejects an invalid token', async () => {
    const response = await fetch(`${baseUrl}/internal/v1/sessions/whatsapp-01/status`, {
      headers: { authorization: 'Bearer wrong-token-value' },
    });
    assert.equal(response.status, 401);
  });

  it('returns a normalized pairing status for an authorized request', async () => {
    const connect = await fetch(`${baseUrl}/internal/v1/sessions/whatsapp-01/connect`, {
      method: 'POST',
      headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ pairing: true }),
    });
    assert.equal(connect.status, 200);
    const body = await connect.json();
    assert.equal(body.status, 'QR_REQUIRED');
    assert.equal(body.qr, 'qr-whatsapp-01');
  });
});
