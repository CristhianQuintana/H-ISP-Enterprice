import { DisconnectReason, fetchLatestBaileysVersion, makeWASocket, useMultiFileAuthState } from '@whiskeysockets/baileys';
import { phoneFromJid, whatsappJid } from './baileys-mapper.js';

export class BaileysProvider {
  constructor(store, logger) {
    this.store = store;
    this.logger = logger;
    this.sockets = new Map();
    this.closing = new Set();
    this.generations = new Map();
    this.version = null;
  }

  capabilities() {
    return {
      provider: 'baileys',
      official: false,
      qrPairing: true,
      multiSession: true,
    };
  }

  async open(sessionId, { pairing, onEvent }) {
    await this.close(sessionId);
    this.closing.delete(sessionId);
    const folder = await this.store.ensureSession(sessionId);
    const auth = await useMultiFileAuthState(folder);
    const version = await this.resolveVersion();
    const socket = makeWASocket({
      version,
      auth: auth.state,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      logger: silentBaileysLogger(),
    });
    const generation = (this.generations.get(sessionId) ?? 0) + 1;
    this.generations.set(sessionId, generation);
    const entry = { socket, pairing, saveChain: Promise.resolve(), generation };
    this.sockets.set(sessionId, entry);

    socket.ev.on('creds.update', () => {
      entry.saveChain = entry.saveChain
        .then(() => auth.saveCreds())
        .catch((error) => {
          this.logger.warn('No se pudieron persistir las credenciales de WhatsApp.', {
            sessionId,
            error: error instanceof Error ? error.message : 'error',
          });
        });
    });

    socket.ev.on('connection.update', (update) => {
      void this.handleUpdate(sessionId, pairing, update, onEvent, generation);
    });

    socket.ev.on('messages.upsert', (payload) => {
      const messages = Array.isArray(payload?.messages) ? payload.messages : [];
      for (const item of messages) {
        if (item.key?.fromMe) continue;
        onEvent({
          type: 'message.received',
          sessionId,
          payload: {
            providerMessageId: item.key?.id ?? null,
            from: phoneFromJid(item.key?.remoteJid),
          },
        });
      }
    });

    socket.ev.on('messages.update', (updates) => {
      const rows = Array.isArray(updates) ? updates : [];
      for (const item of rows) {
        if (!item.key?.fromMe || !item.key?.id) continue;
        const deliveryStatus = deliveryStatusOf(item.update?.status);
        if (!deliveryStatus) continue;
        this.logger.info('WhatsApp actualizó la entrega de un mensaje.', {
          sessionId,
          providerMessageId: item.key.id,
          deliveryStatus,
        });
        onEvent({
          type: 'message.delivery.updated',
          sessionId,
          payload: {
            providerMessageId: item.key.id,
            deliveryStatus,
          },
        });
      }
    });
  }

  isOpen(sessionId) {
    return this.sockets.has(sessionId);
  }

  async close(sessionId) {
    const current = this.sockets.get(sessionId);
    if (!current) return;
    this.closing.add(sessionId);
    try {
      await current.saveChain;
      current.socket.end(undefined);
    } catch (error) {
      this.logger.warn('No se pudo cerrar el socket de WhatsApp.', {
        sessionId,
        error: error instanceof Error ? error.message : 'error',
      });
    }
    if (this.sockets.get(sessionId)?.generation === current.generation) {
      this.sockets.delete(sessionId);
    }
  }

  async logout(sessionId) {
    const current = this.sockets.get(sessionId);
    if (current) {
      this.closing.add(sessionId);
      try {
        await current.saveChain;
        await current.socket.logout();
      } catch (error) {
        this.logger.warn('No se pudo revocar la sesión de WhatsApp.', {
          sessionId,
          error: error instanceof Error ? error.message : 'error',
        });
      }
      this.sockets.delete(sessionId);
    }
    await this.store.clear(sessionId);
  }

  async sendText(sessionId, phoneE164, body) {
    const current = this.sockets.get(sessionId);
    if (!current) {
      return { ok: false, retryable: true, errorMessage: 'La sesión no está abierta.' };
    }
    try {
      const destination = await this.resolveDestination(current.socket, phoneE164);
      if (!destination.ok) return destination;
      const result = await current.socket.sendMessage(destination.jid, { text: body });
      const providerMessageId = result?.key?.id ?? null;
      if (!providerMessageId) {
        return { ok: false, retryable: true, errorMessage: 'WhatsApp no confirmó el identificador del mensaje.' };
      }
      this.logger.info('WhatsApp aceptó un mensaje saliente.', {
        sessionId,
        providerMessageId,
        phoneTail: phoneE164.slice(-4),
      });
      return {
        ok: true,
        retryable: false,
        providerMessageId,
        jid: destination.jid,
      };
    } catch (error) {
      this.logger.warn('Baileys rechazó un envío de WhatsApp.', {
        sessionId,
        phoneTail: phoneE164.slice(-4),
        error: error instanceof Error ? error.message : 'error',
      });
      return {
        ok: false,
        retryable: true,
        errorMessage: error instanceof Error ? error.message : 'No se pudo enviar el mensaje.',
      };
    }
  }

  async sendImage(sessionId, phoneE164, caption, image) {
    const current = this.sockets.get(sessionId);
    if (!current) {
      return { ok: false, retryable: true, errorMessage: 'La sesión no está abierta.' };
    }
    try {
      const destination = await this.resolveDestination(current.socket, phoneE164);
      if (!destination.ok) return destination;
      const text = String(caption ?? '').trim();
      const result = await current.socket.sendMessage(destination.jid, {
        image: image.buffer,
        mimetype: image.mimeType,
        caption: text.slice(0, 1024),
      });
      const providerMessageId = result?.key?.id ?? null;
      if (!providerMessageId) {
        return { ok: false, retryable: true, errorMessage: 'WhatsApp no confirmó el identificador del mensaje.' };
      }
      if (text.length > 1024) {
        await current.socket.sendMessage(destination.jid, { text: text.slice(1024) });
      }
      this.logger.info('WhatsApp aceptó un mensaje saliente con imagen.', {
        sessionId,
        providerMessageId,
        phoneTail: phoneE164.slice(-4),
      });
      return {
        ok: true,
        retryable: false,
        providerMessageId,
        jid: destination.jid,
      };
    } catch (error) {
      this.logger.warn('Baileys rechazó un envío de imagen por WhatsApp.', {
        sessionId,
        phoneTail: phoneE164.slice(-4),
        error: error instanceof Error ? error.message : 'error',
      });
      return {
        ok: false,
        retryable: true,
        errorMessage: error instanceof Error ? error.message : 'No se pudo enviar la imagen.',
      };
    }
  }

  async sendDocument(sessionId, phoneE164, caption, document) {
    const current = this.sockets.get(sessionId);
    if (!current) {
      return { ok: false, retryable: true, errorMessage: 'La sesión no está abierta.' };
    }
    try {
      const destination = await this.resolveDestination(current.socket, phoneE164);
      if (!destination.ok) return destination;
      const text = String(caption ?? '').trim();
      const result = await current.socket.sendMessage(destination.jid, {
        document: document.buffer,
        mimetype: document.mimeType,
        fileName: document.fileName,
        caption: text.slice(0, 1024),
      });
      const providerMessageId = result?.key?.id ?? null;
      if (!providerMessageId) {
        return { ok: false, retryable: true, errorMessage: 'WhatsApp no confirmó el identificador del mensaje.' };
      }
      if (text.length > 1024) {
        await current.socket.sendMessage(destination.jid, { text: text.slice(1024) });
      }
      this.logger.info('WhatsApp aceptó un mensaje saliente con documento.', {
        sessionId,
        providerMessageId,
        phoneTail: phoneE164.slice(-4),
      });
      return {
        ok: true,
        retryable: false,
        providerMessageId,
        jid: destination.jid,
      };
    } catch (error) {
      this.logger.warn('Baileys rechazó un envío de documento por WhatsApp.', {
        sessionId,
        phoneTail: phoneE164.slice(-4),
        error: error instanceof Error ? error.message : 'error',
      });
      return {
        ok: false,
        retryable: true,
        errorMessage: error instanceof Error ? error.message : 'No se pudo enviar el documento.',
      };
    }
  }

  async resolveDestination(socket, phoneE164) {
    const fallback = whatsappJid(phoneE164);
    if (typeof socket.onWhatsApp !== 'function') {
      return { ok: true, jid: fallback };
    }
    const matches = await socket.onWhatsApp(phoneE164);
    const found = Array.isArray(matches) ? matches.find((item) => item?.exists && item?.jid) : null;
    if (!found) {
      return {
        ok: false,
        retryable: false,
        errorMessage: 'El número de destino no está registrado en WhatsApp.',
      };
    }
    return { ok: true, jid: found.jid };
  }

  async handleUpdate(sessionId, pairing, update, onEvent, generation) {
    if (this.generations.get(sessionId) !== generation && update.connection !== 'close') {
      return;
    }
    if (update.qr) {
      onEvent({ type: 'session.qr.updated', sessionId, payload: { qr: update.qr } });
    }
    if (update.isNewLogin) {
      const current = this.sockets.get(sessionId);
      if (current) await current.saveChain;
      onEvent({ type: 'session.status.changed', sessionId, payload: { status: 'AUTHENTICATING' } });
    }
    if (update.connection === 'connecting' && !update.qr) {
      onEvent({
        type: 'session.status.changed',
        sessionId,
        payload: { status: pairing ? 'CONNECTING' : 'AUTHENTICATING' },
      });
    }
    if (update.connection === 'open') {
      const current = this.sockets.get(sessionId);
      if (current) await current.saveChain;
      onEvent({
        type: 'session.status.changed',
        sessionId,
        payload: {
          status: 'CONNECTED',
          phoneNumber: phoneFromJid(current?.socket?.user?.id),
        },
      });
    }
    if (update.connection === 'close') {
      const current = this.sockets.get(sessionId);
      if (current && current.generation !== generation) {
        return;
      }
      if (current) await current.saveChain;
      const intentional = this.closing.has(sessionId);
      this.closing.delete(sessionId);
      if (this.sockets.get(sessionId)?.generation === generation) {
        this.sockets.delete(sessionId);
      }
      if (intentional) return;
      const statusCode = update.lastDisconnect?.error?.output?.statusCode ?? null;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      const restartRequired = statusCode === DisconnectReason.restartRequired;
      this.logger.info('La conexión de WhatsApp se cerró.', {
        sessionId,
        statusCode,
        loggedOut,
        restartRequired,
      });
      onEvent({
        type: 'session.connection.closed',
        sessionId,
        payload: {
          loggedOut,
          restartRequired,
          statusCode,
        },
      });
    }
  }

  async resolveVersion() {
    if (this.version) return this.version;
    try {
      const latest = await fetchLatestBaileysVersion();
      this.version = latest.version;
    } catch (error) {
      this.logger.warn('No se pudo consultar la versión vigente de WhatsApp Web.', {
        error: error instanceof Error ? error.message : 'error',
      });
      this.version = undefined;
    }
    return this.version;
  }
}

function deliveryStatusOf(status) {
  if (status === 2 || status === 'SERVER_ACK') return 'SERVER_ACK';
  if (status === 3 || status === 'DELIVERY_ACK') return 'DELIVERY_ACK';
  if (status === 4 || status === 'READ') return 'READ';
  if (status === 5 || status === 'PLAYED') return 'READ';
  if (status === 0 || status === 'ERROR') return 'ERROR';
  return null;
}

function silentBaileysLogger() {
  const noop = () => undefined;
  return {
    level: 'silent',
    fatal: noop,
    error: noop,
    warn: noop,
    info: noop,
    debug: noop,
    trace: noop,
    child() {
      return silentBaileysLogger();
    },
  };
}
