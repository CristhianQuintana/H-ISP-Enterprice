import { E164_PATTERN } from '../../../config/constants.js';

export function whatsappJid(phoneE164) {
  return `${phoneE164.replace(/^\+/, '')}@s.whatsapp.net`;
}

export function phoneFromJid(jid) {
  if (!jid) return null;
  const digits = String(jid).split('@')[0]?.split(':')[0]?.replace(/\D/g, '') ?? '';
  if (!digits) return null;
  const phone = `+${digits}`;
  return E164_PATTERN.test(phone) ? phone : null;
}

export function normalizePhone(value) {
  const compact = String(value ?? '').trim().replace(/[\s()-]/g, '');
  const withPlus = compact.startsWith('+') ? compact : `+${compact.replace(/^\+/, '')}`;
  if (!E164_PATTERN.test(withPlus)) {
    throw new Error('INVALID_PHONE');
  }
  return withPlus;
}
