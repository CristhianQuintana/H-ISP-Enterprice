export const SERVICE_DOCUMENT_TYPES = ['Factura', 'Recibo por honorarios', 'Boleta', 'Otro'] as const;
export const SERVICE_PAYMENT_METHODS = ['Transferencia', 'Pago en ventanilla (banco)', 'Efectivo', 'Yape', 'Plin', 'Otro'] as const;
export const SERVICE_PROVIDER_TYPES = ['REGISTERED', 'EXTERNAL'] as const;
export const SERVICE_EXTERNAL_DOCUMENTS = ['RUC', 'DNI'] as const;

export type ServiceProviderType = (typeof SERVICE_PROVIDER_TYPES)[number];
export type ServiceExternalDocument = (typeof SERVICE_EXTERNAL_DOCUMENTS)[number];

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function documentLength(kind: ServiceExternalDocument): number {
  return kind === 'RUC' ? 11 : 8;
}

export function documentError(kind: string | null | undefined, number: string | null | undefined): string | null {
  if (kind !== 'RUC' && kind !== 'DNI') return 'Selecciona una opción de la lista.';
  const value = number?.trim() ?? '';
  if (!value) return 'Este campo es obligatorio.';
  if (!/^\d+$/.test(value)) return 'Ingresa únicamente números.';
  const expected = documentLength(kind);
  if (value.length !== expected) {
    return kind === 'RUC' ? 'El RUC debe contener 11 dígitos.' : 'El DNI debe contener 8 dígitos.';
  }
  return null;
}

export function amountError(value: string | null | undefined): string | null {
  const text = (value ?? '').trim().replace(',', '.');
  if (!text) return 'Este campo es obligatorio.';
  if (/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(value ?? '')) return 'Ingresa únicamente números.';
  if ((value ?? '').trim().startsWith('-')) return 'No se permiten valores negativos.';
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 'Ingresa un importe válido.';
  return null;
}

export function requiredTextError(value: string | null | undefined, max: number): string | null {
  const text = value?.trim() ?? '';
  if (!text) return 'Este campo es obligatorio.';
  if (text.length > max) return `El texto no puede superar ${max} caracteres.`;
  return null;
}

export function optionalTextError(value: string | null | undefined, max: number): string | null {
  if (value == null || value === '') return null;
  const text = value.trim();
  if (!text) return null;
  if (text.length > max) return `El texto no puede superar ${max} caracteres.`;
  return null;
}

export function documentNumberError(value: string | null | undefined): string | null {
  if (value == null || value.trim() === '') return null;
  const text = value.trim();
  if (text.length > 80) return 'El texto no puede superar 80 caracteres.';
  if (!/^[A-Za-z0-9][A-Za-z0-9 \-_/_.]*$/.test(text)) {
    return 'El número de comprobante admite letras, números, espacios, guiones y barras.';
  }
  return null;
}

export function dateError(value: string | null | undefined): string | null {
  if (value == null || value.trim() === '') return null;
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return 'La fecha ingresada no es válida.';
  const [yearText, monthText, dayText] = text.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return 'La fecha ingresada no es válida.';
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return 'La fecha ingresada no es válida.';
  }
  return null;
}

export function dateOrderError(issueDate?: string | null, dueDate?: string | null): string | null {
  const start = issueDate?.trim();
  const end = dueDate?.trim();
  if (!start || !end) return null;
  if (end < start) return 'La fecha de vencimiento no puede ser anterior a la fecha de inicio.';
  return null;
}

export function catalogError(value: string | null | undefined, allowed: readonly string[], required: boolean): string | null {
  const text = value?.trim() ?? '';
  if (!text) return required ? 'Selecciona una opción de la lista.' : null;
  if (!allowed.includes(text)) return 'Selecciona una opción de la lista.';
  return null;
}

export function providerSelectionError(input: {
  providerType?: string | null;
  supplierId?: string | null;
  externalDocumentType?: string | null;
  externalDocumentNumber?: string | null;
  externalConfirmed?: boolean;
}): string | null {
  if (input.providerType === 'REGISTERED') {
    if (!input.supplierId) return 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.';
    return null;
  }
  if (input.providerType === 'EXTERNAL') {
    const documentIssue = documentError(input.externalDocumentType, input.externalDocumentNumber);
    if (documentIssue) return documentIssue;
    if (input.externalConfirmed === false) {
      return 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.';
    }
    return null;
  }
  return 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.';
}
