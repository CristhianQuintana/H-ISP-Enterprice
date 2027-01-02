export class MemoryStore {
  constructor() {
    this.ids = new Set();
    this.creds = new Set();
  }

  async ensureRoot() {}

  async ensureSession(sessionId) {
    this.ids.add(sessionId);
    return sessionId;
  }

  async exists(sessionId) {
    return this.ids.has(sessionId);
  }

  async hasCredentials(sessionId) {
    return this.creds.has(sessionId);
  }

  markCredentials(sessionId) {
    this.ids.add(sessionId);
    this.creds.add(sessionId);
  }

  async listSessionIds() {
    return [...this.ids];
  }

  async clear(sessionId) {
    this.ids.delete(sessionId);
    this.creds.delete(sessionId);
  }
}
