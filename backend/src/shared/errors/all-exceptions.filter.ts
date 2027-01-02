import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { StructuredLogger } from '../../platform/logging/structured-logger';
import { getCorrelationId } from '../kernel/correlation';
import { sanitizeErrorMessage } from '../kernel/sanitize-error-message';
import { mapException, toExceptionView } from './map-exception';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: StructuredLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const mapped = mapException(toExceptionView(exception));
    const correlationId = getCorrelationId();

    if (mapped.statusCode >= 500) {
      this.logger.error(
        sanitizeErrorMessage(exception),
        exception instanceof Error ? exception.stack : undefined,
        AllExceptionsFilter.name,
      );
    }

    reply.status(mapped.statusCode).send({
      error: {
        code: mapped.code,
        message: mapped.message,
        correlationId: correlationId ?? null,
      },
    });
  }
}
