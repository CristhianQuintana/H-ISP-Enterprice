/** Preferencias institucionales de zona horaria e idioma. */

export const DEFAULT_PLATFORM_TIMEZONE = 'America/Lima';
export const DEFAULT_PLATFORM_LANGUAGE = 'es';

export const PLATFORM_TIMEZONE_OPTIONS = [
  'America/Lima',
  'UTC',
  'America/Bogota',
  'America/Guayaquil',
  'America/Santiago',
  'America/La_Paz',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'America/New_York',
  'Europe/Madrid',
] as const;

export const PLATFORM_LANGUAGE_OPTIONS = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
] as const;

export type PlatformLanguage = (typeof PLATFORM_LANGUAGE_OPTIONS)[number]['code'];

export interface PlatformPreferences {
  timezone: string;
  language: PlatformLanguage;
}

export const DEFAULT_PLATFORM_PREFERENCES: PlatformPreferences = {
  timezone: DEFAULT_PLATFORM_TIMEZONE,
  language: DEFAULT_PLATFORM_LANGUAGE,
};

export function isValidIanaTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function isSupportedTimeZone(value: string): boolean {
  return (PLATFORM_TIMEZONE_OPTIONS as readonly string[]).includes(value) && isValidIanaTimeZone(value);
}

export function isSupportedLanguage(value: string): value is PlatformLanguage {
  return PLATFORM_LANGUAGE_OPTIONS.some((item) => item.code === value);
}

export function parsePlatformTimezone(raw: unknown): string {
  if (raw && typeof raw === 'object' && 'iana' in raw && typeof (raw as { iana: unknown }).iana === 'string') {
    const iana = (raw as { iana: string }).iana;
    if (isSupportedTimeZone(iana)) return iana;
  }
  return DEFAULT_PLATFORM_TIMEZONE;
}

export function parsePlatformLanguage(raw: unknown): PlatformLanguage {
  if (raw && typeof raw === 'object' && 'locale' in raw && typeof (raw as { locale: unknown }).locale === 'string') {
    const locale = (raw as { locale: string }).locale;
    if (isSupportedLanguage(locale)) return locale;
  }
  return DEFAULT_PLATFORM_LANGUAGE;
}

export function timezoneLabel(iana: string): string {
  try {
    const offset = new Intl.DateTimeFormat('en-US', {
      timeZone: iana,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(new Date())
      .find((part) => part.type === 'timeZoneName')?.value;
    return offset ? `${iana} (${offset.replace('GMT', 'UTC')})` : iana;
  } catch {
    return iana;
  }
}

export function startOfZonedDay(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  const utcGuess = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  const zoned = new Date(utcGuess.toLocaleString('en-US', { timeZone }));
  const diff = utcGuess.getTime() - zoned.getTime();
  return new Date(utcGuess.getTime() + diff);
}
