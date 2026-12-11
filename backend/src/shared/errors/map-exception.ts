export interface MappedError {
  statusCode: number;
  code: string;
  message: string;
}

export type ExceptionView =
  | { type: 'app'; statusCode: number; code: string; message: string }
  | { type: 'prisma'; code: string }
  | { type: 'http'; statusCode: number; response: unknown }
  | { type: 'unknown' };

const INTERNAL_MESSAGE = 'No se pudo completar la operación.';

export function mapException(exception: ExceptionView): MappedError {
  if (exception.type === 'app') {
    return {
      statusCode: exception.statusCode,
      code: exception.code,
      message: exception.message,
    };
  }

  if (exception.type === 'prisma') {
    return mapPrismaCode(exception.code);
  }

  if (exception.type === 'http') {
    if (exception.statusCode >= 500) {
      return {
        statusCode: exception.statusCode,
        code: 'INTERNAL_ERROR',
        message: INTERNAL_MESSAGE,
      };
    }
    return {
      statusCode: exception.statusCode,
      code: httpStatusCode(exception.statusCode),
      message: publicClientMessage(exception.response),
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: INTERNAL_MESSAGE,
  };
}

function mapPrismaCode(code: string): MappedError {
  if (code === 'P2025') {
    return {
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'El registro solicitado no existe.',
    };
  }
  if (code === 'P2002' || code === 'P2003') {
    return {
      statusCode: 409,
      code: 'CONFLICT',
      message: 'La operación entra en conflicto con los datos existentes.',
    };
  }
  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: INTERNAL_MESSAGE,
  };
}

function publicClientMessage(response: unknown): string {
  if (typeof response === 'string') {
    return response.slice(0, 500);
  }
  if (typeof response === 'object' && response !== null && 'message' in response) {
    const message = response.message;
    if (typeof message === 'string') {
      return message.slice(0, 500);
    }
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return message.join(' ').slice(0, 500);
    }
  }
  return 'La solicitud no es válida.';
}

function httpStatusCode(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'TOO_MANY_REQUESTS';
    default:
      return 'REQUEST_REJECTED';
  }
}
