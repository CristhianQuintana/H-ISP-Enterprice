import { resolveExecutivePeriod } from '../../src/modules/identity/application/executive-period';

const now = new Date('2026-12-12T15:00:00-05:00');

describe('resolveExecutivePeriod', () => {
  it('empieza hoy a la medianoche de Lima', () => {
    const period = resolveExecutivePeriod({ period: 'today' }, now);
    expect(period.from.toISOString()).toBe('2026-12-12T05:00:00.000Z');
    expect(period.to.toISOString()).toBe(now.toISOString());
  });

  it('toma los últimos siete días incluyendo hoy', () => {
    const period = resolveExecutivePeriod({ period: '7d' }, now);
    expect(period.from.toISOString()).toBe('2026-12-06T05:00:00.000Z');
  });

  it('rechaza un rango personalizado invertido', () => {
    expect(() => resolveExecutivePeriod({ period: 'custom', from: '2026-12-12', to: '2026-12-01' }, now)).toThrow('INVALID_RANGE');
  });

  it('deja el mes anterior cerrado antes del mes en curso', () => {
    const period = resolveExecutivePeriod({ period: 'previous' }, now);
    expect(period.from.toISOString()).toBe('2026-11-01T05:00:00.000Z');
    expect(period.to.toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });
});
