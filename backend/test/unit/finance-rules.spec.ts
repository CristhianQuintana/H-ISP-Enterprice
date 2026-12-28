import { Prisma } from '@prisma/client';
import {
  balanceOf,
  electronicIssuanceBlocked,
  formatCorrelative,
  lineAmount,
  obligationStatus,
  paymentExceedsBalance,
  sumAmounts,
} from '../../src/modules/finance/finance-rules';

describe('reglas de facturación y cobranza sprint 3', () => {
  it('calcula líneas y totales con dos decimales', () => {
    const line = lineAmount('2', '50.125');
    expect(line.toFixed(2)).toBe('100.25');
    expect(sumAmounts([line, new Prisma.Decimal('9.75')]).toFixed(2)).toBe('110.00');
  });

  it('formatea correlativos sin duplicar series', () => {
    expect(formatCorrelative('RI', 12, 6)).toBe('RI-000012');
  });

  it('calcula saldos de pagos parciales y completos', () => {
    const original = new Prisma.Decimal('100.00');
    expect(obligationStatus(original, new Prisma.Decimal('0'))).toBe('PENDING');
    expect(obligationStatus(original, new Prisma.Decimal('40'))).toBe('PARTIAL');
    expect(obligationStatus(original, new Prisma.Decimal('100'))).toBe('PAID');
    expect(balanceOf(original, new Prisma.Decimal('40')).toFixed(2)).toBe('60.00');
    expect(paymentExceedsBalance(new Prisma.Decimal('20'), new Prisma.Decimal('21'))).toBe(true);
  });

  it('bloquea emisión electrónica productiva hasta validación', () => {
    const block = electronicIssuanceBlocked();
    expect(block.blocked).toBe(true);
    expect(block.reason).toMatch(/deshabilitada/i);
  });
});
