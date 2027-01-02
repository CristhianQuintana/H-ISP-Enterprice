import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { SESSION_ID_PATTERN } from '../../config/constants.js';
import { ServiceError } from '../../domain/errors.js';

export class FileSessionStore {
  constructor(rootPath) {
    this.rootPath = rootPath;
  }

  sessionPath(sessionId) {
    assertSessionId(sessionId);
    return join(this.rootPath, sessionId);
  }

  async ensureRoot() {
    await mkdir(this.rootPath, { recursive: true });
  }

  async ensureSession(sessionId) {
    const path = this.sessionPath(sessionId);
    await mkdir(path, { recursive: true });
    return path;
  }

  async exists(sessionId) {
    try {
      const info = await stat(this.sessionPath(sessionId));
      return info.isDirectory();
    } catch {
      return false;
    }
  }

  async hasCredentials(sessionId) {
    try {
      const raw = JSON.parse(await readFile(join(this.sessionPath(sessionId), 'creds.json'), 'utf8'));
      return Boolean(raw?.me?.id);
    } catch {
      return false;
    }
  }

  async listSessionIds() {
    await this.ensureRoot();
    const entries = await readdir(this.rootPath, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && SESSION_ID_PATTERN.test(entry.name)).map((entry) => entry.name);
  }

  async clear(sessionId) {
    await rm(this.sessionPath(sessionId), { recursive: true, force: true });
  }
}

export function assertSessionId(sessionId) {
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    throw new ServiceError('INVALID_SESSION_ID', 'El identificador de sesión no es válido.', 400);
  }
}
