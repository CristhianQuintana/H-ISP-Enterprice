import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error';

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseClock(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) {
    return null;
  }
  return CLOCK.test(trimmed) ? trimmed : null;
}

export function resolveSchedule(
  start: string | null | undefined,
  end: string | null | undefined,
  nightShift: boolean,
): { workStartTime: Date | null; workEndTime: Date | null; nightShift: boolean } {
  const startText = start?.trim() ?? '';
  const endText = end?.trim() ?? '';
  if (!startText && !endText) {
    return { workStartTime: null, workEndTime: null, nightShift: false };
  }
  if (!startText || !endText) {
    throw new AppError('INVALID_SCHEDULE', 'Indique la hora de entrada y la hora de salida, o deje ambas vacías.', 400);
  }
  if (!CLOCK.test(startText) || !CLOCK.test(endText)) {
    throw new AppError('INVALID_SCHEDULE', 'Use el formato de 24 horas HH:mm, entre 00:00 y 23:59.', 400);
  }
  if (!nightShift && startText >= endText) {
    throw new AppError(
      'INVALID_SCHEDULE',
      'La hora de salida debe ser posterior a la hora de entrada.',
      400,
    );
  }
  if (nightShift && startText === endText) {
    throw new AppError('INVALID_SCHEDULE', 'La entrada y la salida no pueden ser la misma hora.', 400);
  }
  return {
    workStartTime: clockDate(startText),
    workEndTime: clockDate(endText),
    nightShift,
  };
}

export function resolveSalary(
  amount: string | null | undefined,
  currency: string | null | undefined,
): { salaryAmount: Prisma.Decimal | null; salaryCurrency: string | null } {
  const text = amount?.trim() ?? '';
  const code = currency?.trim() ?? '';
  if (!text && !code) {
    return { salaryAmount: null, salaryCurrency: null };
  }
  if (!text || !/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new AppError('INVALID_SALARY', 'Ingresa un monto numérico igual o mayor que cero.', 400);
  }
  const value = new Prisma.Decimal(text);
  if (value.lt(0)) {
    throw new AppError('INVALID_SALARY', 'Ingresa un monto numérico igual o mayor que cero.', 400);
  }
  if (code !== 'PEN' && code !== 'USD') {
    throw new AppError('INVALID_SALARY', 'Seleccione soles (PEN) o dólares (USD).', 400);
  }
  return { salaryAmount: value, salaryCurrency: code };
}

function clockDate(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}
