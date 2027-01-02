import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SessionManager } from '../../src/application/session-manager.js';
import { createLogger } from '../../src/infrastructure/logging/logger.js';
import { FakeProvider } from '../helpers/fake-provider.js';
import { MemoryStore } from '../helpers/memory-store.js';

function createManager() {
  const store = new MemoryStore();
  const provider = new FakeProvider();
  const events = { publish: async () => undefined };
  const manager = new SessionManager({
    store,
    provider,
    events,
    logger: createLogger('fatal'),
    maxSessions: 4,
  });
  return { manager, store, provider };
}

describe('SessionManager', () => {
  it('emits a QR for a pairing session and isolates credentials by id', async () => {
    const { manager, store } = createManager();
    await store.ensureSession('whatsapp-01');
    const first = await manager.connect('whatsapp-01', { pairing: true });
    assert.equal(first.status, 'QR_REQUIRED');
    assert.equal(first.qr, 'qr-whatsapp-01');

    await store.ensureSession('whatsapp-02');
    const second = await manager.connect('whatsapp-02', { pairing: true });
    assert.equal(second.qr, 'qr-whatsapp-02');
    assert.notEqual(first.qr, second.qr);
  });

  it('reuses the current QR while pairing is still active', async () => {
    const { manager, store } = createManager();
    await store.ensureSession('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: true });
    const restarted = await manager.connect('whatsapp-01', { pairing: true });
    assert.equal(restarted.status, 'QR_REQUIRED');
    assert.equal(restarted.qr, 'qr-whatsapp-01');
  });

  it('returns the authenticated session instead of starting a second pairing', async () => {
    const { manager, store, provider } = createManager();
    await store.ensureSession('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: true });
    provider.emit('whatsapp-01', {
      type: 'session.status.changed',
      sessionId: 'whatsapp-01',
      payload: { status: 'CONNECTED', phoneNumber: '+51911111111' },
    });
    const recovered = await manager.connect('whatsapp-01', { pairing: true });
    assert.equal(recovered.status, 'CONNECTED');
    assert.equal(recovered.qr, null);
  });

  it('clears the QR after the provider reports CONNECTED', async () => {
    const { manager, store, provider } = createManager();
    await store.ensureSession('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: true });
    provider.emit('whatsapp-01', {
      type: 'session.status.changed',
      sessionId: 'whatsapp-01',
      payload: { status: 'CONNECTED', phoneNumber: '+51911111111' },
    });
    const status = await manager.status('whatsapp-01');
    assert.equal(status.status, 'CONNECTED');
    assert.equal(status.qr, null);
    assert.equal(status.phoneNumber, '+51911111111');
  });

  it('reconnects after WhatsApp requires a restart following the QR scan', async () => {
    const { manager, store, provider } = createManager();
    await store.ensureSession('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: true });
    store.markCredentials('whatsapp-01');
    provider.emit('whatsapp-01', {
      type: 'session.status.changed',
      sessionId: 'whatsapp-01',
      payload: { status: 'AUTHENTICATING' },
    });
    await manager.onProviderEvent({
      type: 'session.connection.closed',
      sessionId: 'whatsapp-01',
      payload: { loggedOut: false, restartRequired: true, statusCode: 515 },
    });
    const status = await manager.status('whatsapp-01');
    assert.equal(status.status, 'CONNECTED');
    assert.equal(status.qr, null);
  });

  it('issues a new QR after logout and a later pairing request', async () => {
    const { manager, store } = createManager();
    store.markCredentials('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: false });
    await manager.logout('whatsapp-01');
    const paired = await manager.connect('whatsapp-01', { pairing: true });
    assert.equal(paired.status, 'QR_REQUIRED');
    assert.equal(paired.qr, 'qr-whatsapp-01');
  });

  it('reconnects an authenticated session after a temporary close without clearing credentials', async () => {
    const { manager, store, provider } = createManager();
    store.markCredentials('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: false });
    await manager.onProviderEvent({
      type: 'session.connection.closed',
      sessionId: 'whatsapp-01',
      payload: { loggedOut: false, restartRequired: false, statusCode: 408 },
    });
    assert.equal((await manager.status('whatsapp-01')).status, 'RECONNECTING');
    assert.equal(await store.hasCredentials('whatsapp-01'), true);
    manager.clearReconnect('whatsapp-01');
    await manager.connect('whatsapp-01', { pairing: false });
    assert.equal((await manager.status('whatsapp-01')).status, 'CONNECTED');
    assert.equal(provider.isOpen('whatsapp-01'), true);
  });

  it('keeps the other sessions when one is disconnected', async () => {
    const { manager, store } = createManager();
    await store.ensureSession('whatsapp-01');
    store.markCredentials('whatsapp-02');
    await manager.connect('whatsapp-01', { pairing: true });
    await manager.connect('whatsapp-02', { pairing: false });
    await manager.disconnect('whatsapp-01');
    assert.equal((await manager.status('whatsapp-01')).status, 'DISCONNECTED');
    assert.equal((await manager.status('whatsapp-02')).status, 'CONNECTED');
  });

  it('recovers stored credentials instead of issuing a new QR', async () => {
    const { manager, store } = createManager();
    store.markCredentials('whatsapp-01');
    const recovered = await manager.connect('whatsapp-01', { pairing: true });
    assert.equal(recovered.status, 'CONNECTED');
    assert.equal(recovered.qr, null);
  });
});
