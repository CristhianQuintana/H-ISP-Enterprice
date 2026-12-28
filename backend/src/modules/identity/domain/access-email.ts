import { InvalidEmailError, normalizeEmail } from '../../../shared/kernel/normalize-email';

export type AccessEmailSource = 'corporate' | 'personal' | 'manual';

export function optionalAccessEmail(value: string | null | undefined): string {
  if (!value?.trim()) return '';
  try {
    return normalizeEmail(value);
  } catch (error) {
    if (error instanceof InvalidEmailError) return '';
    throw error;
  }
}

/** Prioridad: correo corporativo válido, luego personal válido, luego ingreso manual. */
export function resolveAccessEmail(
  corporate: string | null | undefined,
  personal: string | null | undefined,
): { email: string; source: AccessEmailSource } {
  const corporateEmail = optionalAccessEmail(corporate);
  if (corporateEmail) return { email: corporateEmail, source: 'corporate' };
  const personalEmail = optionalAccessEmail(personal);
  if (personalEmail) return { email: personalEmail, source: 'personal' };
  return { email: '', source: 'manual' };
}
