import {
  addCalendarOffset,
  extractVariables,
  messageVariableError,
  pastSendPolicy,
  sequenceError,
} from '../../src/modules/reminders/reminder-rules';

describe('reglas de recordatorios de clientes', () => {
  it('rechaza momentos duplicados y cantidades inválidas', () => {
    expect(sequenceError([{ amount: 3, unit: 'DAY', direction: 'BEFORE' }])).toBeNull();
    expect(sequenceError([
      { amount: 3, unit: 'DAY', direction: 'BEFORE' },
      { amount: 3, unit: 'DAY', direction: 'BEFORE' },
    ])).toContain('duplicado');
    expect(sequenceError([{ amount: 0, unit: 'DAY', direction: 'BEFORE' }])).toContain('mayor que cero');
    expect(sequenceError([{ amount: 2, unit: 'DAY', direction: 'SAME' }])).toContain('cero');
  });

  it('calcula la fecha de envío según cantidad, unidad y relación', () => {
    const eventDate = new Date(Date.UTC(2027, 0, 15));
    expect(addCalendarOffset(eventDate, { amount: 3, unit: 'DAY', direction: 'BEFORE' }).toISOString().slice(0, 10)).toBe('2027-01-12');
    expect(addCalendarOffset(eventDate, { amount: 1, unit: 'WEEK', direction: 'AFTER' }).toISOString().slice(0, 10)).toBe('2027-01-22');
    expect(addCalendarOffset(eventDate, { amount: 0, unit: 'DAY', direction: 'SAME' }).toISOString().slice(0, 10)).toBe('2027-01-15');
  });

  it('omite envíos cuya fecha calculada ya pasó', () => {
    const scheduled = new Date('2026-12-22T09:00:00-05:00');
    expect(pastSendPolicy(scheduled, new Date('2026-12-22T10:00:00-05:00'))).toBe('SKIP');
    expect(pastSendPolicy(scheduled, new Date('2026-12-22T08:30:00-05:00'))).toBe('SEND');
  });

  it('valida variables según el evento', () => {
    expect(extractVariables('Hola {{nombre_cliente}}, vence {{fecha_vencimiento}}')).toEqual(['nombre_cliente', 'fecha_vencimiento']);
    expect(messageVariableError('RECEIPT_DUE', 'Hola {{nombre_cliente}}')).toBeNull();
    expect(messageVariableError('INSTALLATION_SCHEDULED', 'Monto {{monto}}')).toContain('monto');
  });
});
