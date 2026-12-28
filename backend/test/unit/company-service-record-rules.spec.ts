import {
  amountError,
  dateError,
  dateOrderError,
  documentError,
  documentNumberError,
  providerSelectionError,
} from '../../src/modules/commercial/company-service-record-rules';

describe('company service record rules', () => {
  it('accepts only digit documents with the expected length', () => {
    expect(documentError('RUC', '20123456789')).toBeNull();
    expect(documentError('DNI', '12345678')).toBeNull();
    expect(documentError('RUC', '2012345678A')).toBe('Ingresa únicamente números.');
    expect(documentError('DNI', '1234567')).toBe('El DNI debe contener 8 dígitos.');
    expect(documentError('RUC', '201234567890')).toBe('El RUC debe contener 11 dígitos.');
  });

  it('rejects letters and negative amounts', () => {
    expect(amountError('150.50')).toBeNull();
    expect(amountError('0')).toBeNull();
    expect(amountError('-1')).toBe('No se permiten valores negativos.');
    expect(amountError('12a')).toBe('Ingresa únicamente números.');
    expect(amountError('12.345')).toBe('Ingresa un importe válido.');
  });

  it('rejects invalid dates and inverted validity', () => {
    expect(dateError('2026-02-31')).toBe('La fecha ingresada no es válida.');
    expect(dateError('2026-12-19')).toBeNull();
    expect(dateOrderError('2026-12-20', '2026-12-19')).toBe('La fecha de vencimiento no puede ser anterior a la fecha de inicio.');
  });

  it('keeps alphanumeric voucher numbers and requires a real provider selection', () => {
    expect(documentNumberError('F001-123')).toBeNull();
    expect(providerSelectionError({ providerType: 'REGISTERED', supplierId: '' })).toBe(
      'Selecciona un proveedor registrado o confirma los datos del proveedor externo.',
    );
    expect(providerSelectionError({
      providerType: 'EXTERNAL',
      externalDocumentType: 'RUC',
      externalDocumentNumber: '20123456789',
      externalConfirmed: true,
    })).toBeNull();
  });
});
