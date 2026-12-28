const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export function networkFieldError(value: string | null | undefined, kind: 'ip' | 'cidr'): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  if (kind === 'ip') return isIp(text) ? null : 'Ingresa una dirección IP válida.';
  const [address, prefix] = text.split('/');
  if (!address || prefix === undefined || !isIp(address)) return 'Ingresa un bloque CIDR válido.';
  const bits = Number(prefix);
  const max = address.includes(':') ? 128 : 32;
  if (!Number.isInteger(bits) || bits < 0 || bits > max) return 'Ingresa un bloque CIDR válido.';
  return null;
}

export function cciError(value: string | null | undefined): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  return /^\d{20}$/.test(text) ? null : 'Verifica la longitud y formato de la cuenta interbancaria.';
}

export function lastDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.slice(-4).padStart(Math.min(4, digits.length), '0');
}

function isIp(value: string): boolean {
  if (IPV4.test(value)) return true;
  return value.includes(':') && /^[0-9a-f:]+$/i.test(value) && value.length <= 45;
}
