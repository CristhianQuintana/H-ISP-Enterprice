const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface ShiftInput {
  shiftNumber: 1 | 2;
  start: string;
  end: string;
}

export interface DayInput {
  weekday: number;
  working: boolean;
  lunchStart?: string | null;
  lunchEnd?: string | null;
  shifts: ShiftInput[];
}

export function scheduleError(days: DayInput[]): string | null {
  if (days.length !== 7) return 'Configure los siete días de la semana.';
  const weekdays = new Set(days.map((day) => day.weekday));
  if (weekdays.size !== 7 || [...weekdays].some((day) => day < 1 || day > 7)) return 'Cada día de la semana debe aparecer una vez.';
  for (const day of days) {
    const label = weekdayLabel(day.weekday);
    if (!day.working) {
      if (day.shifts.length > 0) return `${label} está marcado como descanso y no puede tener turnos.`;
      continue;
    }
    if (day.shifts.length < 1 || day.shifts.length > 2) return `${label} debe tener uno o dos turnos completos.`;
    const ordered = [...day.shifts].sort((left, right) => left.shiftNumber - right.shiftNumber);
    for (const shift of ordered) {
      if (!CLOCK.test(shift.start) || !CLOCK.test(shift.end)) return `${label}: use el formato de 24 horas HH:mm.`;
      if (shift.start >= shift.end) return `${label}: la hora de salida debe ser posterior a la hora de entrada.`;
    }
    const first = ordered[0];
    const second = ordered[1];
    if (first && second && rangesOverlap(first.start, first.end, second.start, second.end)) {
      return `${label}: el segundo turno no debe superponerse con el primero.`;
    }
    const lunch = lunchError(label, day.lunchStart, day.lunchEnd, ordered);
    if (lunch) return lunch;
  }
  return null;
}

export function weeklyMinutes(days: DayInput[]): number {
  return days.reduce((total, day) => {
    if (!day.working) return total;
    return total + day.shifts.reduce((sum, shift) => sum + minutes(shift.end) - minutes(shift.start), 0);
  }, 0);
}

function lunchError(label: string, start: string | null | undefined, end: string | null | undefined, shifts: ShiftInput[]): string | null {
  if (!start && !end) return null;
  if (!start || !end || !CLOCK.test(start) || !CLOCK.test(end) || start >= end) {
    return `${label}: indique el inicio y el fin del almuerzo.`;
  }
  if (shifts.some((shift) => rangesOverlap(shift.start, shift.end, start, end))) {
    return `${label}: el almuerzo no debe cruzarse con un turno.`;
  }
  return null;
}

function rangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && startB < endA;
}

function minutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function weekdayLabel(weekday: number): string {
  return ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][weekday] ?? 'Día';
}

export function personFieldError(input: {
  firstName: string;
  paternalSurname: string;
  maternalSurname: string;
  birthDate?: string | null;
  personalPhone?: string | null;
  corporatePhone?: string | null;
}): string | null {
  for (const [label, value] of [
    ['Los nombres', input.firstName],
    ['El apellido paterno', input.paternalSurname],
    ['El apellido materno', input.maternalSurname],
  ] as const) {
    if (value.trim() && !/^[\p{L}\s'.-]+$/u.test(value.trim())) {
      return `${label} solo admite letras, espacios, tildes y guiones.`;
    }
  }
  if (input.birthDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate)) return 'La fecha de nacimiento no es válida.';
    const today = new Date().toISOString().slice(0, 10);
    if (input.birthDate > today) return 'La fecha de nacimiento no puede ser futura.';
  }
  for (const [label, value] of [
    ['El teléfono personal', input.personalPhone],
    ['El teléfono corporativo', input.corporatePhone],
  ] as const) {
    const digits = value?.trim() ?? '';
    if (digits && !/^\d{9}$/.test(digits)) return `${label} debe tener 9 dígitos.`;
  }
  return null;
}
