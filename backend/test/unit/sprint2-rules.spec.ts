import { customerIdentityError, presentEquipment, serviceChanges } from '../../src/modules/commercial/customer-rules';
import { movementError, projectStock, stockDeltas, type MovementDraft } from '../../src/modules/warehouse/inventory-rules';

const domestic = {
  customerType: 'DOMESTIC' as const,
  documentType: 'DNI' as const,
  documentNumber: '27427864',
  email: 'cliente@cotas.pe',
  latitude: null,
  longitude: null,
};

describe('clientes y servicios del sprint 2', () => {
  it('acepta un cliente doméstico con DNI y correo', () => {
    expect(customerIdentityError(domestic)).toBeNull();
  });

  it('acepta un cliente corporativo con RUC', () => {
    expect(customerIdentityError({ ...domestic, customerType: 'CORPORATE', documentType: 'RUC', documentNumber: '20552103816' })).toBeNull();
  });

  it('rechaza un cliente sin correo', () => {
    expect(customerIdentityError({ ...domestic, email: ' ' })).toMatch(/correo/);
  });

  it('rechaza coordenadas fuera de rango', () => {
    expect(customerIdentityError({ ...domestic, latitude: '95', longitude: '-77' })).toMatch(/latitud/i);
  });

  it('conserva el precio anterior cuando cambia la renta', () => {
    const changes = serviceChanges({ rentPrice: '80.00', capacity: '100' }, { rentPrice: '90.00', capacity: '100' });
    expect(changes).toEqual([{ field: 'rentPrice', previousValue: '80.00', nextValue: '90.00' }]);
  });

  it('oculta la IP y la clave del equipo sin permiso', () => {
    const hidden = presentEquipment({ equipmentIp: '10.0.0.8', equipmentSecretCipher: 'cipher' }, false);
    expect(hidden.equipmentIp).toBeNull();
    expect(hidden).not.toHaveProperty('equipmentPassword');
    expect(hidden.hasEquipmentSecret).toBe(true);
    expect(JSON.stringify(hidden)).not.toContain('cipher');
  });
});

describe('existencias de almacén', () => {
  const base: MovementDraft = {
    movementType: 'ENTRY',
    status: 'CONFIRMED',
    quantity: '2',
    operationalStatus: 'NEW',
    originId: null,
    destinationId: 'alm-a',
    adjustmentSign: null,
  };

  it('un borrador no altera existencias', () => {
    expect(stockDeltas({ ...base, status: 'DRAFT' })).toEqual([]);
  });

  it('una transferencia resta del origen y suma al destino sin duplicar el total', () => {
    const deltas = stockDeltas({
      ...base,
      movementType: 'TRANSFER',
      originId: 'alm-a',
      destinationId: 'alm-b',
    });
    expect(deltas.map((item) => item.deltaCents)).toEqual([-200, 200]);
    expect(deltas.reduce((sum, item) => sum + item.deltaCents, 0)).toBe(0);
  });

  it('una salida no deja existencias negativas', () => {
    const projected = projectStock(
      [{ warehouseId: 'alm-a', operationalStatus: 'NEW', quantityCents: 100 }],
      stockDeltas({ ...base, movementType: 'EXIT', originId: 'alm-a', destinationId: null, quantity: '2' }),
    );
    expect(projected.shortage?.warehouseId).toBe('alm-a');
  });

  it('un ingreso confirmado incrementa el almacén destino', () => {
    const projected = projectStock([], stockDeltas(base));
    expect(projected.shortage).toBeNull();
    expect(projected.balances[0]?.quantityCents).toBe(200);
  });

  it('una anulación deja de afectar el saldo', () => {
    expect(stockDeltas({ ...base, status: 'VOIDED' })).toEqual([]);
  });

  it('rechaza una transferencia al mismo almacén', () => {
    expect(movementError({ ...base, movementType: 'TRANSFER', originId: 'alm-a', destinationId: 'alm-a' })).toMatch(/distintos/);
  });
});
