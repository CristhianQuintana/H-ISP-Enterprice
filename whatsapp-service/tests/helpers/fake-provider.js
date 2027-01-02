export class FakeProvider {
  constructor() {
    this.opened = new Map();
    this.sent = [];
  }

  capabilities() {
    return { provider: 'fake', official: false, qrPairing: true, multiSession: true };
  }

  async open(sessionId, { pairing, onEvent }) {
    this.opened.delete(sessionId);
    this.opened.set(sessionId, { pairing, onEvent });
    onEvent({ type: 'session.status.changed', sessionId, payload: { status: pairing ? 'CONNECTING' : 'AUTHENTICATING' } });
    if (pairing) {
      onEvent({ type: 'session.qr.updated', sessionId, payload: { qr: `qr-${sessionId}` } });
    } else {
      onEvent({
        type: 'session.status.changed',
        sessionId,
        payload: { status: 'CONNECTED', phoneNumber: '+51900000000' },
      });
    }
  }

  isOpen(sessionId) {
    return this.opened.has(sessionId);
  }

  async close(sessionId) {
    this.opened.delete(sessionId);
  }

  async logout(sessionId) {
    this.opened.delete(sessionId);
  }

  async sendText(sessionId, phone, body) {
    this.sent.push({ sessionId, phone, body });
    return { ok: true, retryable: false, providerMessageId: `msg-${this.sent.length}` };
  }

  async sendImage(sessionId, phone, caption, image) {
    this.sent.push({ sessionId, phone, body: caption, imageMimeType: image.mimeType, imageBytes: image.buffer.length });
    return { ok: true, retryable: false, providerMessageId: `msg-${this.sent.length}` };
  }

  async sendDocument(sessionId, phone, caption, document) {
    this.sent.push({ sessionId, phone, body: caption, documentMimeType: document.mimeType, documentBytes: document.buffer.length, fileName: document.fileName });
    return { ok: true, retryable: false, providerMessageId: `msg-${this.sent.length}` };
  }

  emit(sessionId, event) {
    this.opened.get(sessionId)?.onEvent(event);
  }
}
