import { personFieldError, scheduleError, weeklyMinutes, type DayInput } from '../../src/modules/personnel/week-schedule';

function day(weekday: number, working: boolean, shifts: DayInput['shifts'] = [], lunchStart: string | null = null, lunchEnd: string | null = null): DayInput {
  return { weekday, working, shifts, lunchStart, lunchEnd };
}

const week = [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
  weekday <= 5
    ? day(weekday, true, [{ shiftNumber: 1, start: '08:00', end: '13:00' }, { shiftNumber: 2, start: '14:00', end: '18:15' }], '13:00', '14:00')
    : day(weekday, false),
);

describe('horario semanal', () => {
  it('acepta turnos distintos y un almuerzo entre ellos', () => {
    expect(scheduleError(week)).toBeNull();
    expect(weeklyMinutes(week)).toBe(5 * (5 * 60 + 4 * 60 + 15));
  });

  it('rechaza una salida anterior a la entrada', () => {
    const invalid = week.map((item) => item.weekday === 1 ? day(1, true, [{ shiftNumber: 1, start: '18:00', end: '08:00' }]) : item);
    expect(scheduleError(invalid)).toMatch(/posterior a la hora de entrada/);
  });

  it('rechaza turnos superpuestos', () => {
    const invalid = week.map((item) => item.weekday === 2 ? day(2, true, [{ shiftNumber: 1, start: '08:00', end: '14:00' }, { shiftNumber: 2, start: '13:00', end: '18:00' }]) : item);
    expect(scheduleError(invalid)).toMatch(/superponerse/);
  });

  it('rechaza horas en un día de descanso', () => {
    const invalid = week.map((item) => item.weekday === 7 ? day(7, false, [{ shiftNumber: 1, start: '08:00', end: '12:00' }]) : item);
    expect(scheduleError(invalid)).toMatch(/descanso/);
  });
});

describe('datos personales', () => {
  it('rechaza números en el nombre y un teléfono incompleto', () => {
    expect(personFieldError({ firstName: 'Ana2', paternalSurname: 'Paz', maternalSurname: 'Ríos' })).toMatch(/letras/);
    expect(personFieldError({ firstName: 'Ana', paternalSurname: 'Paz', maternalSurname: 'Ríos', personalPhone: '98765' })).toMatch(/9 dígitos/);
  });

  it('rechaza una fecha de nacimiento futura', () => {
    expect(personFieldError({ firstName: 'Ana', paternalSurname: 'Paz', maternalSurname: '', birthDate: '2999-01-01' })).toMatch(/futura/);
  });
});
