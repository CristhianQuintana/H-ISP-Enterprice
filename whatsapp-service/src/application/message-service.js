import { ServiceError } from '../domain/errors.js';
import { normalizePhone } from '../infrastructure/providers/baileys/baileys-mapper.js';

export class MessageService {
  constructor({ sessions, provider, events, logger }) {
    this.sessions = sessions;
    this.provider = provider;
    this.events = events;
    this.logger = logger;
    this.sent = new Map();
  }

  async send({ sessionId, to, body, idempotencyKey, image, document }) {
    if (!idempotencyKey || String(idempotencyKey).trim().length < 8) {
      throw new ServiceError('INVALID_IDEMPOTENCY', 'La clave de idempotencia es obligatoria.', 400);
    }
    if (!body || String(body).trim().length === 0 || String(body).length > 4000) {
      throw new ServiceError('INVALID_MESSAGE', 'El mensaje no es válido.', 400);
    }
    const media = parseImage(image);
    const file = parseDocument(document);
    if (media && file) {
      throw new ServiceError('INVALID_ATTACHMENT', 'El mensaje no puede incluir imagen y documento a la vez.', 400);
    }
    let phone;
    try {
      phone = normalizePhone(to);
    } catch {
      throw new ServiceError('INVALID_PHONE', 'El número de destino no es válido.', 400);
    }

    const cached = this.sent.get(idempotencyKey);
    if (cached) return cached;

    const status = await this.sessions.status(sessionId);
    if (status.status !== 'CONNECTED') {
      throw new ServiceError('SESSION_NOT_CONNECTED', 'La sesión no está autenticada.', 409);
    }

    const result = file
      ? await this.provider.sendDocument(sessionId, phone, String(body).trim(), file)
      : media
        ? await this.provider.sendImage(sessionId, phone, String(body).trim(), media)
        : await this.provider.sendText(sessionId, phone, String(body).trim());
    const accepted = result.ok === true && Boolean(result.providerMessageId);
    const response = {
      sessionId,
      idempotencyKey,
      accepted,
      retryable: result.retryable === true,
      providerMessageId: result.providerMessageId ?? null,
      status: accepted ? 'SENT' : 'FAILED',
      errorMessage: accepted ? null : result.errorMessage ?? 'No se pudo enviar el mensaje.',
    };
    if (accepted) this.sent.set(idempotencyKey, response);
    await this.events.publish('message.status.updated', sessionId, {
      idempotencyKey,
      status: response.status,
      providerMessageId: response.providerMessageId,
    });
    this.logger.info('Resultado de envío WhatsApp.', {
      sessionId,
      idempotencyKey,
      accepted,
      providerMessageId: response.providerMessageId,
      phoneTail: phone.slice(-4),
    });
    if (!accepted) {
      this.logger.warn('El envío de WhatsApp no fue confirmado.', {
        sessionId,
        idempotencyKey,
        error: response.errorMessage,
      });
    }
    return response;
  }
}

function parseDocument(document) {
  if (document == null) return null;
  if (typeof document !== 'object') {
    throw new ServiceError('INVALID_DOCUMENT', 'El documento adjunto no es válido.', 400);
  }
  const mimeType = String(document.mimeType ?? '');
  if (mimeType !== 'application/pdf') {
    throw new ServiceError('INVALID_DOCUMENT', 'El documento debe ser un PDF.', 400);
  }
  const fileName = String(document.fileName ?? '').trim();
  if (!fileName || fileName.length > 180) {
    throw new ServiceError('INVALID_DOCUMENT', 'El nombre del documento no es válido.', 400);
  }
  const dataBase64 = String(document.dataBase64 ?? '');
  if (!dataBase64) {
    throw new ServiceError('INVALID_DOCUMENT', 'El documento adjunto está vacío.', 400);
  }
  const buffer = Buffer.from(dataBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw new ServiceError('INVALID_DOCUMENT', 'El documento debe pesar hasta 5 MB.', 400);
  }
  return { mimeType, fileName, buffer };
}

function parseImage(image) {
  if (image == null) return null;
  if (typeof image !== 'object') {
    throw new ServiceError('INVALID_IMAGE', 'La imagen adjunta no es válida.', 400);
  }
  const mimeType = String(image.mimeType ?? '');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    throw new ServiceError('INVALID_IMAGE', 'La imagen debe ser JPEG, PNG o WebP.', 400);
  }
  const dataBase64 = String(image.dataBase64 ?? '');
  if (!dataBase64) {
    throw new ServiceError('INVALID_IMAGE', 'La imagen adjunta está vacía.', 400);
  }
  const buffer = Buffer.from(dataBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw new ServiceError('INVALID_IMAGE', 'La imagen debe pesar hasta 5 MB.', 400);
  }
  return { mimeType, buffer };
}
