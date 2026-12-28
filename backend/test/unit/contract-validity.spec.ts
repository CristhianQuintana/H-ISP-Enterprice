import { addContractValidity, capacityError, validityError } from '../../src/modules/commercial/contract-validity';

describe('vigencia contractual y capacidad', () => {
  it('suma doce meses desde el 1 de enero de 2027', () => {
    expect(addContractValidity('2027-01-01', 12, 'MONTHS')).toBe('2028-01-01');
  });

  it('ajusta febrero en año bisiesto', () => {
    expect(addContractValidity('2024-01-31', 1, 'MONTHS')).toBe('2024-02-29');
    expect(addContractValidity('2025-01-31', 1, 'MONTHS')).toBe('2025-02-28');
  });

  it('suma días calendario', () => {
    expect(addContractValidity('2027-01-01', 10, 'DAYS')).toBe('2027-01-11');
  });

  it('rechaza duración no positiva y vencimiento anterior al inicio', () => {
    expect(validityError({ validityAmount: 0, validityUnit: 'MONTHS' })).toMatch(/mayor que cero/);
    expect(validityError({ contractDate: '2027-01-10', validUntil: '2027-01-01' })).toMatch(/anterior/);
  });

  it('exige unidad de capacidad', () => {
    expect(capacityError('100', '')).toMatch(/unidad/);
    expect(capacityError('100', 'Mbps')).toBeNull();
    expect(capacityError('0', 'Mbps')).toMatch(/positivo/);
  });
});
