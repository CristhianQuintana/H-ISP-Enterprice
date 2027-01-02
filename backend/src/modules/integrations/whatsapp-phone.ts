import { AppError } from '../../shared/errors/app-error';

const E164 = /^\+[1-9]\d{7,14}$/;

export function normalizeWhatsAppPhone(value: string): string {
  const compact = value.trim().replace(/[\s()-]/g, '');
  const withPlus = compact.startsWith('+') ? compact : `+${compact.replace(/^\+/, '')}`;
  if (!E164.test(withPlus)) {
    throw new AppError('INVALID_PHONE', 'Ingresa un número de WhatsApp con prefijo internacional válido.', 400);
  }
  return withPlus;
}

export function whatsappJid(phoneE164: string): string {
  return `${phoneE164.replace(/^\+/, '')}@s.whatsapp.net`;
}

export function phoneFromJid(jid: string | undefined): string | null {
  if (!jid) return null;
  const digits = jid.split('@')[0]?.split(':')[0]?.replace(/\D/g, '') ?? '';
  if (!digits) return null;
  const phone = `+${digits}`;
  return E164.test(phone) ? phone : null;
}
