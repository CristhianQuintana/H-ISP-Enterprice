import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { FastifyReply } from 'fastify';
import { StructuredLogger } from '../../platform/logging/structured-logger';
import { getCorrelationId } from '../kernel/correlation';
import { sanitizeErrorMessage } from '../kernel/sanitize-error-message';
import { AppError } from './app-error';
import { mapException, type ExceptionView } from './map-exception';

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

function toExceptionView(exception: unknown): ExceptionView {
  if (exception instanceof AppError) {
    return {
      type: 'app',
      statusCode: exception.statusCode,
      code: exception.code,
      message: exception.message,
    };
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    return { type: 'prisma', code: exception.code };
  }
  if (exception instanceof HttpException) {
    return {
      type: 'http',
      statusCode: exception.getStatus(),
      response: exception.getResponse(),
    };
  }
  return { type: 'unknown' };
}
