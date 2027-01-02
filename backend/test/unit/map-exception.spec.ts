import { AppError } from '../../src/shared/errors/app-error';
import { mapException, toExceptionView } from '../../src/shared/errors/map-exception';

describe('mapException', () => {
  it('preserves an application error', () => {
    const error = new AppError('FORBIDDEN', 'Operación no autorizada.', 403);
    const mapped = mapException({
      type: 'app',
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
    });

    expect(mapped).toEqual({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Operación no autorizada.',
    });
  });

  it('returns validation messages for a client error and hides internal failures', () => {
    const validation = mapException({
      type: 'http',
      statusCode: 400,
      response: { message: ['companyId must be a UUID'] },
    });
    const internal = mapException({
      type: 'http',
      statusCode: 500,
      response: 'select * from users',
    });
    const unknown = mapException({ type: 'unknown' });

    expect(validation).toMatchObject({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'companyId must be a UUID',
    });
    expect(internal.message).toBe('No se pudo completar la operación.');
    expect(unknown.message).toBe('No se pudo completar la operación.');
    expect(internal.message).not.toContain('select');
  });

  it('preserves a 429 rate-limit response', () => {
    const limited = mapException({
      type: 'http',
      statusCode: 429,
      response: 'Demasiadas solicitudes. Espere un momento e intente de nuevo.',
    });

    expect(limited).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Demasiadas solicitudes. Espere un momento e intente de nuevo.',
    });
  });

  it('maps a Fastify rate-limit error to HTTP 429', () => {
    const error = new Error('Rate limit exceeded, retry in 19 seconds') as Error & { statusCode: number };
    error.statusCode = 429;

    expect(mapException(toExceptionView(error))).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Demasiadas solicitudes. Espere un momento e intente de nuevo.',
    });
  });



  it('maps unique and missing Prisma errors without exposing the query', () => {
    const conflict = mapException({ type: 'prisma', code: 'P2002' });
    const missing = mapException({ type: 'prisma', code: 'P2025' });

    expect(conflict).toMatchObject({ statusCode: 409, code: 'CONFLICT' });
    expect(missing).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(conflict.message).not.toContain('constraint');
  });
});
