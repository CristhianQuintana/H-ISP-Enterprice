import { normalizeWhatsAppPhone, phoneFromJid, whatsappJid } from '../../src/modules/integrations/whatsapp-phone';
import { isSupportedLanguage, isSupportedTimeZone, parsePlatformTimezone } from '../../src/platform/settings/platform-preferences';
import { AppError } from '../../src/shared/errors/app-error';

describe('whatsapp phone', () => {
  it('normalizes an international number', () => {
    expect(normalizeWhatsAppPhone('+51 987 654 321')).toBe('+51987654321');
    expect(whatsappJid('+51987654321')).toBe('51987654321@s.whatsapp.net');
    expect(phoneFromJid('51987654321:12@s.whatsapp.net')).toBe('+51987654321');
  });

  it('rejects an invalid number', () => {
    expect(() => normalizeWhatsAppPhone('123')).toThrow(AppError);
  });
});

describe('platform preferences', () => {
  it('accepts America/Lima and the platform languages', () => {
    expect(isSupportedTimeZone('America/Lima')).toBe(true);
    expect(isSupportedLanguage('es')).toBe(true);
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('fr')).toBe(false);
    expect(parsePlatformTimezone({ iana: 'America/Lima' })).toBe('America/Lima');
  });
});
