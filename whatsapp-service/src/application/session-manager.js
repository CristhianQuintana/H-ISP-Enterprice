import {
  MAX_RECONNECT_ATTEMPTS,
  PAIRING_TTL_MS,
  QR_TTL_MS,
  RECONNECT_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
} from '../config/constants.js';
import { ServiceError } from '../domain/errors.js';
import { assertSessionId } from '../infrastructure/persistence/file-session-store.js';

const PAIRING_STATUSES = ['CONNECTING', 'QR_REQUIRED', 'AUTHENTICATING'];

export class SessionManager {
  constructor({ store, provider, events, logger, maxSessions }) {
    this.store = store;
    this.provider = provider;
    this.events = events;
    this.logger = logger;
    this.maxSessions = maxSessions;
    this.sessions = new Map();
    this.reconnectTimers = new Map();
    this.connecting = new Map();
  }

  async restore() {
    const ids = await this.store.listSessionIds();
    for (const sessionId of ids.slice(0, this.maxSessions)) {
      if (!(await this.hasCredentials(sessionId))) continue;
      try {
        await this.connect(sessionId, { pairing: false, restore: true });
      } catch (error) {
        this.logger.warn('No se pudo restaurar una sesión de WhatsApp.', {
          sessionId,
          error: error instanceof Error ? error.message : 'error',
        });
        this.write(sessionId, {
          status: 'RECONNECTING',
          lastError: 'La sesión autenticada se está recuperando.',
        });
        this.scheduleReconnect(sessionId);
      }
    }
  }

  list() {
    return [...this.sessions.values()].map((session) => this.present(session, false));
  }

  async status(sessionId) {
    assertSessionId(sessionId);
    const session = this.sessions.get(sessionId);
    if (!session) {
      if (await this.hasCredentials(sessionId)) {
        try {
          return await this.connect(sessionId, { pairing: false, restore: true });
        } catch {
          return this.present(
            {
              sessionId,
              status: 'RECONNECTING',
              qr: null,
              qrExpiresAt: null,
              phoneNumber: null,
              lastConnectedAt: null,
              lastDisconnectedAt: null,
              lastError: 'La sesión autenticada se está recuperando.',
            },
            true,
          );
        }
      }
      return this.present(
        {
          sessionId,
          status: 'NOT_CONFIGURED',
          qr: null,
          qrExpiresAt: null,
          phoneNumber: null,
          lastConnectedAt: null,
          lastDisconnectedAt: null,
          lastError: null,
        },
        true,
      );
    }
    this.expireQr(session);
    return this.present(session, true);
  }

  async connect(sessionId, { pairing, restore = false }) {
    assertSessionId(sessionId);
    const inflight = this.connecting.get(sessionId);
    if (inflight) return inflight;
    const run = this.openSession(sessionId, { pairing, restore });
    this.connecting.set(sessionId, run);
    try {
      return await run;
    } finally {
      if (this.connecting.get(sessionId) === run) this.connecting.delete(sessionId);
    }
  }

  async openSession(sessionId, { pairing, restore = false }) {
    const current = this.sessions.get(sessionId);
    const socketOpen = typeof this.provider.isOpen === 'function' ? this.provider.isOpen(sessionId) : Boolean(current);
    if (current?.status === 'CONNECTED' && socketOpen) {
      return this.present(current, true);
    }
    if (current && PAIRING_STATUSES.includes(current.status) && pairing) {
      this.expireQr(current);
      if (current.qr && current.qrExpiresAt && Date.parse(current.qrExpiresAt) > Date.now()) {
        return this.present(current, true);
      }
      this.clearReconnect(sessionId);
      await this.provider.close(sessionId);
    } else if (current?.status === 'CONNECTED' && !socketOpen) {
      pairing = false;
    }
    if (!this.sessions.has(sessionId) && this.sessions.size >= this.maxSessions) {
      throw new ServiceError('SESSION_LIMIT', 'Se alcanzó el máximo de sesiones independientes.', 409);
    }
    const stored = await this.hasCredentials(sessionId);
    if (pairing && stored) pairing = false;
    if (!pairing && !stored) {
      throw new ServiceError('SESSION_UNAVAILABLE', 'No hay credenciales guardadas para reconectar. Inicia la vinculación por QR.', 409);
    }

    const session = this.ensure(sessionId);
    session.status = pairing ? 'CONNECTING' : 'RECONNECTING';
    session.pairing = pairing;
    session.qr = pairing ? session.qr : null;
    session.qrExpiresAt = pairing ? session.qrExpiresAt : null;
    session.lastError = null;
    session.reconnectAttempts = pairing ? 0 : session.reconnectAttempts;
    await this.provider.open(sessionId, {
      pairing,
      onEvent: (event) => {
        void this.onProviderEvent(event);
      },
    });
    if (pairing) {
      session.pairingExpiresAt = Date.now() + PAIRING_TTL_MS;
    }
    await this.events.publish('session.status.changed', sessionId, { status: session.status });
    return this.present(session, true);
  }

  async disconnect(sessionId) {
    assertSessionId(sessionId);
    this.clearReconnect(sessionId);
    const session = this.ensure(sessionId);
    session.pairing = false;
    await this.provider.close(sessionId);
    session.status = 'DISCONNECTED';
    session.qr = null;
    session.qrExpiresAt = null;
    session.lastDisconnectedAt = new Date().toISOString();
    await this.events.publish('session.status.changed', sessionId, { status: session.status });
    return this.present(session, false);
  }

  async logout(sessionId) {
    assertSessionId(sessionId);
    this.clearReconnect(sessionId);
    const session = this.ensure(sessionId);
    session.pairing = false;
    await this.provider.logout(sessionId);
    await this.store.clear(sessionId);
    session.status = 'LOGGED_OUT';
    session.qr = null;
    session.phoneNumber = null;
    session.lastDisconnectedAt = new Date().toISOString();
    await this.events.publish('session.status.changed', sessionId, { status: session.status });
    return this.present(session, false);
  }

  async stop() {
    for (const sessionId of this.sessions.keys()) {
      this.clearReconnect(sessionId);
      const session = this.sessions.get(sessionId);
      if (session) session.pairing = false;
      await this.provider.close(sessionId);
    }
  }

  async onProviderEvent(event) {
    const session = this.ensure(event.sessionId);
    if (event.type === 'session.qr.updated') {
      session.qr = event.payload.qr;
      session.qrExpiresAt = new Date(Date.now() + QR_TTL_MS).toISOString();
      session.status = 'QR_REQUIRED';
      session.lastError = null;
      await this.events.publish('session.qr.updated', event.sessionId, { expiresAt: session.qrExpiresAt });
      await this.events.publish('session.status.changed', event.sessionId, { status: session.status });
      return;
    }
    if (event.type === 'session.status.changed') {
      if (event.payload.status === 'CONNECTING' && (session.status === 'QR_REQUIRED' || session.qr)) {
        return;
      }
      session.status = event.payload.status;
      if (event.payload.status === 'AUTHENTICATING') {
        session.qr = null;
        session.qrExpiresAt = null;
        session.lastError = null;
      }
      if (event.payload.status === 'CONNECTED') {
        session.qr = null;
        session.qrExpiresAt = null;
        session.pairing = false;
        session.reconnectAttempts = 0;
        session.phoneNumber = event.payload.phoneNumber ?? session.phoneNumber;
        session.lastConnectedAt = new Date().toISOString();
        session.lastError = null;
        this.clearReconnect(event.sessionId);
      }
      await this.events.publish('session.status.changed', event.sessionId, {
        status: session.status,
        phoneNumber: session.phoneNumber,
      });
      return;
    }
    if (event.type === 'session.connection.closed') {
      session.qr = null;
      session.qrExpiresAt = null;
      session.lastDisconnectedAt = new Date().toISOString();
      if (event.payload.loggedOut) {
        session.status = 'LOGGED_OUT';
        session.pairing = false;
        session.lastError = 'La sesión de WhatsApp se cerró.';
        await this.store.clear(event.sessionId);
        await this.events.publish('session.connection.closed', event.sessionId, {
          status: session.status,
          loggedOut: true,
        });
        return;
      }
      if (event.payload.restartRequired || session.status === 'AUTHENTICATING') {
        session.status = 'AUTHENTICATING';
        session.lastError = null;
        await this.events.publish('session.status.changed', event.sessionId, { status: session.status });
        await this.reopenAfterPairing(event.sessionId);
        return;
      }
      if (session.pairing) {
        session.status = 'CONNECTING';
        session.lastError = null;
        await this.events.publish('session.connection.closed', event.sessionId, {
          status: session.status,
          loggedOut: false,
        });
        await this.reopenPairing(event.sessionId);
        return;
      }
      session.status = 'RECONNECTING';
      session.lastError = 'La conexión se interrumpió. Se está recuperando la sesión autenticada.';
      this.scheduleReconnect(event.sessionId);
      await this.events.publish('session.connection.closed', event.sessionId, {
        status: session.status,
        loggedOut: false,
      });
      return;
    }
    if (event.type === 'message.received') {
      await this.events.publish('message.received', event.sessionId, event.payload);
    }
    if (event.type === 'message.delivery.updated') {
      await this.events.publish('message.delivery.updated', event.sessionId, event.payload);
    }
  }

  expireQr(session) {
    if (session.qrExpiresAt && Date.parse(session.qrExpiresAt) <= Date.now() && session.status !== 'CONNECTED') {
      session.qr = null;
    }
    if (
      session.pairingExpiresAt
      && session.pairingExpiresAt <= Date.now()
      && session.status !== 'CONNECTED'
      && session.status !== 'AUTHENTICATING'
      && session.pairing
    ) {
      session.qr = null;
      session.pairing = false;
      session.status = 'DISCONNECTED';
      session.lastError = 'La vinculación expiró.';
    }
  }

  async reopenAfterPairing(sessionId) {
    try {
      await this.connect(sessionId, { pairing: false, restore: true });
    } catch (error) {
      this.logger.warn('No se pudo completar el reinicio posterior al escaneo del QR.', {
        sessionId,
        error: error instanceof Error ? error.message : 'error',
      });
      const session = this.ensure(sessionId);
      session.status = 'RECONNECTING';
      session.lastError = 'WhatsApp pidió reiniciar la sesión. Se está recuperando.';
      this.scheduleReconnect(sessionId);
      await this.events.publish('session.status.changed', sessionId, { status: session.status });
    }
  }

  async reopenPairing(sessionId) {
    const session = this.ensure(sessionId);
    if (session.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      session.status = 'ERROR';
      session.pairing = false;
      session.lastError = 'No se pudo generar un nuevo código QR.';
      await this.events.publish('session.status.changed', sessionId, { status: session.status });
      return;
    }
    session.reconnectAttempts += 1;
    try {
      await this.connect(sessionId, { pairing: true, restore: true });
    } catch (error) {
      this.logger.warn('No se pudo reabrir la vinculación por QR.', {
        sessionId,
        error: error instanceof Error ? error.message : 'error',
      });
      session.status = 'ERROR';
      session.lastError = 'No se pudo generar un nuevo código QR.';
      await this.events.publish('session.status.changed', sessionId, { status: session.status });
    }
  }

  scheduleReconnect(sessionId) {
    const session = this.ensure(sessionId);
    this.clearReconnect(sessionId);
    session.reconnectAttempts += 1;
    session.status = 'RECONNECTING';
    const delay = Math.min(RECONNECT_DELAY_MS * session.reconnectAttempts, RECONNECT_MAX_DELAY_MS);
    const timer = setTimeout(() => {
      void this.connect(sessionId, { pairing: false }).catch((error) => {
        this.logger.warn('La reconexión controlada falló.', {
          sessionId,
          error: error instanceof Error ? error.message : 'error',
        });
        this.scheduleReconnect(sessionId);
      });
    }, delay);
    this.reconnectTimers.set(sessionId, timer);
  }

  clearReconnect(sessionId) {
    const timer = this.reconnectTimers.get(sessionId);
    if (timer) clearTimeout(timer);
    this.reconnectTimers.delete(sessionId);
  }

  async hasCredentials(sessionId) {
    if (typeof this.store.hasCredentials === 'function') {
      return this.store.hasCredentials(sessionId);
    }
    return this.store.exists(sessionId);
  }

  ensure(sessionId) {
    const current = this.sessions.get(sessionId);
    if (current) return current;
    const created = {
      sessionId,
      status: 'NOT_CONFIGURED',
      pairing: false,
      qr: null,
      qrExpiresAt: null,
      pairingExpiresAt: null,
      phoneNumber: null,
      lastConnectedAt: null,
      lastDisconnectedAt: null,
      lastError: null,
      reconnectAttempts: 0,
    };
    this.sessions.set(sessionId, created);
    return created;
  }

  write(sessionId, patch) {
    Object.assign(this.ensure(sessionId), patch);
  }

  present(session, includeQr) {
    return {
      sessionId: session.sessionId,
      status: session.status,
      phoneNumber: session.phoneNumber,
      lastConnectedAt: session.lastConnectedAt,
      lastDisconnectedAt: session.lastDisconnectedAt,
      lastError: session.lastError,
      qr: includeQr ? session.qr : null,
      qrExpiresAt: includeQr ? session.qrExpiresAt : null,
    };
  }
}
