import { Injectable } from '@nestjs/common';
import type { LogLevel } from '../../config/config.types';
import { getCorrelationId } from '../../shared/kernel/correlation';

const LEVEL_ORDER: Record<LogLevel, number> = {
  fatal: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  trace: 5,
};

const SENSITIVE_KEY = /password|secret|token|authorization|cookie|hash/i;

@Injectable()
export class StructuredLogger {
  constructor(private readonly minimumLevel: LogLevel) {}

  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, stack?: string, context?: string): void {
    this.write('error', message, context, stack);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('trace', message, context);
  }

  private write(level: LogLevel, message: unknown, context?: string, stack?: string): void {
    if (LEVEL_ORDER[level] > LEVEL_ORDER[this.minimumLevel]) {
      return;
    }

    const payload = {
      time: new Date().toISOString(),
      level,
      context: context ?? null,
      correlationId: getCorrelationId() ?? null,
      message: this.formatMessage(message),
      stack: stack ? stack.slice(0, 4_000) : undefined,
    };
    const line = `${JSON.stringify(payload)}\n`;
    if (level === 'error' || level === 'fatal') {
      process.stderr.write(line);
      return;
    }
    process.stdout.write(line);
  }

  private formatMessage(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }
    if (message instanceof Error) {
      return message.message;
    }
    try {
      return JSON.stringify(message, redact);
    } catch {
      return 'Unserializable log message.';
    }
  }
}

function redact(_key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(_key)) {
    return '[redacted]';
  }
  return value;
}
