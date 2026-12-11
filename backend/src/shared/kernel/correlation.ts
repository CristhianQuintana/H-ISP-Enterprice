import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface RequestContext {
  correlationId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function resolveCorrelationId(header: unknown): string {
  if (typeof header === 'string' && UUID_PATTERN.test(header)) {
    return header.toLowerCase();
  }
  return randomUUID();
}

export function enterRequestContext(context: RequestContext): void {
  storage.enterWith(context);
}

export function getCorrelationId(): string | undefined {
  return storage.getStore()?.correlationId;
}
