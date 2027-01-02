export const CONTRACT_MODALITIES = ['DIRECT_PURCHASE', 'PROCUREMENT', 'TENDER'] as const;
export type ContractModality = (typeof CONTRACT_MODALITIES)[number];

export const WORK_TYPES = ['INSTALLATION', 'MAINTENANCE', 'REMOVAL', 'OTHER'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export const EVIDENCE_CATEGORIES = ['BEFORE', 'AFTER', 'POWER', 'SPEED', 'NAVIGATION'] as const;

export function modalityError(value: string): string | null {
  if (!CONTRACT_MODALITIES.includes(value as ContractModality)) {
    return 'La modalidad debe ser compra directa, contrataciones o licitaciones.';
  }
  return null;
}

export function workTypeError(value: string): string | null {
  if (!WORK_TYPES.includes(value as WorkType)) {
    return 'El tipo de trabajo no está autorizado.';
  }
  return null;
}

export function moneyPairError(amount: string | null | undefined, currency: string | null | undefined, label: string): string | null {
  const hasAmount = Boolean(amount?.trim());
  const hasCurrency = Boolean(currency?.trim());
  if (hasAmount && !hasCurrency) return `${label}: indique la moneda.`;
  if (hasCurrency && currency !== 'PEN' && currency !== 'USD') return `${label}: solo PEN o USD.`;
  if (hasAmount && !/^\d+(\.\d{1,2})?$/.test(amount!.trim().replace(',', '.'))) return `${label}: monto inválido.`;
  return null;
}

export function companyScopeDenied(actorCompanyIds: readonly string[], requested: string | undefined, isAdmin: boolean): boolean {
  if (!requested) return false;
  if (isAdmin) return false;
  return !actorCompanyIds.includes(requested);
}

export function filterAuthorizedCompanies(requested: string[] | undefined, allowed: readonly string[]): string[] {
  if (!requested || requested.length === 0) return [...allowed];
  return requested.filter((id) => allowed.includes(id));
}
