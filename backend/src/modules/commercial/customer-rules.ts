export type CustomerType = 'DOMESTIC' | 'CORPORATE';
export type CustomerDocument = 'DNI' | 'RUC' | 'CE';

export interface CustomerIdentity {
  customerType: CustomerType;
  documentType: CustomerDocument;
  documentNumber: string;
  email: string;
  latitude: string | null;
  longitude: string | null;
}

export function customerIdentityError(input: CustomerIdentity): string | null {
  const email = input.email.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'El correo electrónico es obligatorio.';
  }
  const document = input.documentNumber.trim();
  if (input.customerType === 'CORPORATE') {
    if (input.documentType !== 'RUC' || !/^\d{11}$/.test(document)) {
      return 'Un cliente corporativo se identifica con un RUC de 11 dígitos.';
    }
  } else if (input.documentType === 'DNI') {
    if (!/^\d{8}$/.test(document)) return 'El DNI debe tener 8 dígitos.';
  } else if (input.documentType === 'CE') {
    if (!/^[A-Za-z0-9]{9,12}$/.test(document)) return 'El carné de extranjería debe tener entre 9 y 12 caracteres.';
  } else {
    return 'Un cliente doméstico se identifica con DNI o carné de extranjería.';
  }
  return coordinateError(input.latitude, input.longitude);
}

export function coordinateError(latitude: string | null, longitude: string | null): string | null {
  const lat = latitude?.trim() ?? '';
  const lng = longitude?.trim() ?? '';
  if (!lat && !lng) return null;
  if (!lat || !lng) return 'Indique latitud y longitud, o deje ambas vacías.';
  const latValue = Number(lat);
  const lngValue = Number(lng);
  if (!Number.isFinite(latValue) || latValue < -90 || latValue > 90) return 'La latitud debe estar entre -90 y 90.';
  if (!Number.isFinite(lngValue) || lngValue < -180 || lngValue > 180) return 'La longitud debe estar entre -180 y 180.';
  if (latValue === 0 && lngValue === 0) return 'Las coordenadas 0,0 no corresponden a una ubicación real del cliente.';
  return null;
}

export function normalizeMoney(value: string | null | undefined): string {
  return (value ?? '').trim().replace(',', '.');
}

export function moneyError(value: string | null, label: string): string | null {
  if (!value || !value.trim()) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(normalizeMoney(value))) return `${label} debe ser un monto mayor o igual a 0 con hasta dos decimales.`;
  return null;
}

const TRACKED_SERVICE_FIELDS = [
  'capacity',
  'capacityUnit',
  'planName',
  'currency',
  'installationPrice',
  'rentPrice',
  'agreement',
  'contractNumber',
  'contractDate',
  'validFrom',
  'validUntil',
  'recordedStatus',
  'installationBusinessDays',
] as const;

export function serviceChanges(
  previous: Record<string, string | null>,
  next: Record<string, string | null>,
): Array<{ field: string; previousValue: string | null; nextValue: string | null }> {
  return TRACKED_SERVICE_FIELDS.flatMap((field) => {
    const before = previous[field] ?? null;
    const after = next[field] ?? null;
    return before === after ? [] : [{ field, previousValue: before, nextValue: after }];
  });
}

export function presentEquipment<T extends { equipmentIp: string | null; equipmentSecretCipher: string | null }>(
  service: T,
  canSeeEquipment: boolean,
): Omit<T, 'equipmentSecretCipher'> & { hasEquipmentSecret: boolean; equipmentPassword?: string } {
  const { equipmentSecretCipher, ...rest } = service;
  return {
    ...rest,
    equipmentIp: canSeeEquipment ? service.equipmentIp : null,
    hasEquipmentSecret: Boolean(equipmentSecretCipher),
  };
}
