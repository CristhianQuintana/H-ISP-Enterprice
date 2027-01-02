import { ServiceError } from '../../domain/errors.js';
import { assertServiceAuth } from '../../infrastructure/security/auth.js';

export function createRouter({ config, sessions, messages, logger }) {
  const hits = new Map();

  return async function route(request, response) {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const correlationId = header(request, 'x-correlation-id') || crypto.randomUUID();
    response.setHeader('x-correlation-id', correlationId);

    try {
      if (request.method === 'GET' && url.pathname === '/internal/v1/health') {
        return json(response, 200, { status: 'ok' });
      }
      if (request.method === 'GET' && url.pathname === '/internal/v1/ready') {
        return json(response, 200, { status: 'ready' });
      }

      assertServiceAuth(request.headers.authorization, config.token);
      assertRateLimit(hits, request.socket.remoteAddress ?? 'unknown');

      if (request.method === 'GET' && url.pathname === '/internal/v1/sessions') {
        return json(response, 200, { items: sessions.list() });
      }

      const sessionMatch = url.pathname.match(/^\/internal\/v1\/sessions\/([^/]+)(?:\/(connect|status|disconnect|logout))?$/);
      if (sessionMatch) {
        const sessionId = decodeURIComponent(sessionMatch[1]);
        const action = sessionMatch[2];
        if (request.method === 'GET' && action === 'status') {
          return json(response, 200, await sessions.status(sessionId));
        }
        if (request.method === 'POST' && action === 'connect') {
          const body = await readJson(request);
          const pairing = body?.pairing !== false;
          return json(response, 200, await sessions.connect(sessionId, { pairing }));
        }
        if (request.method === 'POST' && action === 'disconnect') {
          return json(response, 200, await sessions.disconnect(sessionId));
        }
        if (request.method === 'POST' && action === 'logout') {
          return json(response, 200, await sessions.logout(sessionId));
        }
      }

      if (request.method === 'POST' && url.pathname === '/internal/v1/messages') {
        const body = await readJson(request);
        return json(response, 200, await messages.send({
          sessionId: body.sessionId,
          to: body.to,
          body: body.body,
          idempotencyKey: body.idempotencyKey,
          image: body.image,
          document: body.document,
        }));
      }

      throw new ServiceError('NOT_FOUND', 'La ruta interna no existe.', 404);
    } catch (error) {
      const status = error instanceof ServiceError ? error.status : 500;
      const code = error instanceof ServiceError ? error.code : 'INTERNAL_ERROR';
      const message = error instanceof ServiceError ? error.message : 'El servicio no pudo completar la operación.';
      if (status >= 500) {
        logger.error('Error interno del servicio WhatsApp.', { correlationId, code });
      }
      return json(response, status, { code, message, correlationId });
    }
  };
}

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ServiceError('INVALID_JSON', 'El cuerpo de la solicitud no es JSON válido.', 400);
  }
}

function header(request, name) {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function assertRateLimit(hits, key) {
  const now = Date.now();
  const windowMs = 60_000;
  const current = hits.get(key) ?? [];
  const recent = current.filter((stamp) => now - stamp < windowMs);
  if (recent.length >= 120) {
    throw new ServiceError('RATE_LIMITED', 'Se alcanzó el límite de solicitudes internas.', 429);
  }
  recent.push(now);
  hits.set(key, recent);
}
