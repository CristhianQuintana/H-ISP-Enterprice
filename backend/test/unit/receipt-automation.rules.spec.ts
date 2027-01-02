import {
  DEFAULT_MESSAGE_TEMPLATE,
  extractTokens,
  collectionPeriodAccess,
  receiptIdempotencyKey,
  renderReceiptMessage,
  unknownTokens,
  unresolvedReceiptTokens,
} from '../../src/modules/finance/receipt-automation.rules';

describe('receipt automation rules', () => {
  it('acepta la plantilla inicial y rechaza tokens desconocidos', () => {
    expect(unknownTokens(DEFAULT_MESSAGE_TEMPLATE)).toEqual([]);
    expect(extractTokens(DEFAULT_MESSAGE_TEMPLATE)).toEqual([
      'nombre_cliente',
      'periodo',
      'numero_recibo',
      'monto',
      'empresa',
    ]);
    expect(unknownTokens('Hola {{token_libre}}')).toEqual(['token_libre']);
  });

  it('resuelve variables y detecta valores faltantes', () => {
    const values = {
      nombre_cliente: 'Ana',
      periodo: 'noviembre 2026',
      numero_recibo: '898',
      monto: 'S/ 100.00',
      empresa: 'COTAS PERÚ S.A.C.',
    };
    expect(unresolvedReceiptTokens(DEFAULT_MESSAGE_TEMPLATE, values)).toEqual([]);
    expect(renderReceiptMessage(DEFAULT_MESSAGE_TEMPLATE, values)).toContain('Ana');
    expect(unresolvedReceiptTokens(DEFAULT_MESSAGE_TEMPLATE, { ...values, plan: '' })).toEqual([]);
    expect(unresolvedReceiptTokens('Plan {{plan}}', { plan: '' })).toEqual(['plan']);
  });

  it('usa una clave estable por obligación pagada', () => {
    expect(receiptIdempotencyKey('obl-1')).toBe('obl-1:PAID');
  });
});

describe('collection period access', () => {
  it('bloquea un periodo vencido por su fecha de cierre aunque el mes actual coincida', () => {
    const access = collectionPeriodAccess({
      period: '2026-11',
      obligationCount: 2,
      pendingCount: 1,
      dueDates: [new Date('2026-11-30T00:00:00.000Z')],
      today: '2026-12-31',
    });
    expect(access.canConfigure).toBe(false);
    expect(access.status).toBe('EXPIRED');
  });

  it('permite configurar un periodo vigente con saldo pendiente', () => {
    const access = collectionPeriodAccess({
      period: '2026-12',
      obligationCount: 1,
      pendingCount: 1,
      dueDates: [new Date('2026-12-31T00:00:00.000Z')],
      today: '2026-12-31',
    });
    expect(access).toMatchObject({ canConfigure: true, status: 'OPEN', closesOn: '2026-12-31' });
  });

  it('bloquea un periodo cerrado cuando ya no hay saldos pendientes', () => {
    const access = collectionPeriodAccess({
      period: '2026-12',
      obligationCount: 3,
      pendingCount: 0,
      dueDates: [new Date('2026-12-31T00:00:00.000Z')],
      today: '2026-12-15',
    });
    expect(access.status).toBe('CLOSED');
    expect(access.canConfigure).toBe(false);
  });
});
