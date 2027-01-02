import {
  addCalendarOffset,
  extractVariables,
  messageVariableError,
  momentError,
  pastSendPolicy,
  sequenceError,
  unresolvedVariables,
} from '../../src/modules/reminders/reminder-rules';
import { serviceDueOn } from '../../src/modules/finance/service-due-on';

describe('reglas de recordatorios de clientes', () => {
  it('rechaza momentos duplicados y cantidades inválidas', () => {
    expect(sequenceError([{ amount: 3, unit: 'DAY', direction: 'BEFORE' }])).toBeNull();
    expect(sequenceError([
      { amount: 3, unit: 'DAY', direction: 'BEFORE' },
      { amount: 3, unit: 'DAY', direction: 'BEFORE' },
    ])).toContain('duplicado');
    expect(sequenceError([{ amount: 0, unit: 'DAY', direction: 'BEFORE' }])).toContain('mayor que cero');
    expect(sequenceError([{ amount: 2, unit: 'DAY', direction: 'SAME' }])).toContain('mismo día');
    expect(momentError({ amount: 1.5, unit: 'DAY', direction: 'BEFORE' })).toContain('entero');
  });

  it('calcula la fecha de envío según cantidad, unidad y relación', () => {
    const eventDate = new Date(Date.UTC(2027, 0, 15));
    expect(addCalendarOffset(eventDate, { amount: 5, unit: 'DAY', direction: 'BEFORE' }).toISOString().slice(0, 10)).toBe('2027-01-10');
    expect(addCalendarOffset(eventDate, { amount: 2, unit: 'DAY', direction: 'BEFORE' }).toISOString().slice(0, 10)).toBe('2027-01-13');
    expect(addCalendarOffset(eventDate, { amount: 1, unit: 'DAY', direction: 'BEFORE' }).toISOString().slice(0, 10)).toBe('2027-01-14');
    expect(addCalendarOffset(eventDate, { amount: 0, unit: 'DAY', direction: 'SAME' }).toISOString().slice(0, 10)).toBe('2027-01-15');
    expect(addCalendarOffset(eventDate, { amount: 1, unit: 'DAY', direction: 'AFTER' }).toISOString().slice(0, 10)).toBe('2027-01-16');
    expect(addCalendarOffset(eventDate, { amount: 1, unit: 'WEEK', direction: 'AFTER' }).toISOString().slice(0, 10)).toBe('2027-01-22');
  });

  it('omite envíos cuya fecha calculada ya pasó', () => {
    const scheduled = new Date('2026-12-22T09:00:00-05:00');
    expect(pastSendPolicy(scheduled, new Date('2026-12-22T10:00:00-05:00'))).toBe('SKIP');
    expect(pastSendPolicy(scheduled, new Date('2026-12-22T08:30:00-05:00'))).toBe('SEND');
  });

  it('valida variables según el evento y detecta marcadores sin resolver', () => {
    expect(extractVariables('Hola {{nombre_cliente}}, vence {{fecha_vencimiento}}')).toEqual(['nombre_cliente', 'fecha_vencimiento']);
    expect(messageVariableError('RECEIPT_DUE', 'Hola {{nombre_cliente}}')).toBeNull();
    expect(messageVariableError('INSTALLATION_SCHEDULED', 'Monto {{monto}}')).toContain('monto');
    expect(unresolvedVariables('Pago {{monto}}', { monto: '' })).toEqual(['monto']);
    expect(unresolvedVariables('Pago {{monto}}', { monto: 'PEN 50.00' })).toEqual([]);
  });

  it('usa la misma regla de cobranza para el día de cobro del servicio', () => {
    const fallback = new Date(Date.UTC(2027, 1, 28));
    expect(serviceDueOn('2027-02', fallback, 'CUSTOM', new Date(Date.UTC(2026, 0, 31))).toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(serviceDueOn('2027-01', fallback, 'CUSTOM', new Date(Date.UTC(2026, 0, 31))).toISOString().slice(0, 10)).toBe('2027-01-31');
    expect(serviceDueOn('2027-04', fallback, 'CUSTOM', new Date(Date.UTC(2026, 0, 31))).toISOString().slice(0, 10)).toBe('2027-04-30');
    expect(serviceDueOn('2027-03', fallback, 'AUTOMATIC', new Date(Date.UTC(2026, 0, 15))).toISOString().slice(0, 10)).toBe('2027-02-28');
  });
});
