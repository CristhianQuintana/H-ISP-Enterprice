import type { GeocodeContext } from './geocode-types';

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bjr\./gi, 'Jirón'],
  [/\bjr\b/gi, 'Jirón'],
  [/\bav\./gi, 'Avenida'],
  [/\bav\b/gi, 'Avenida'],
  [/\bavda\.?/gi, 'Avenida'],
  [/\bpsje\.?/gi, 'Pasaje'],
  [/\bpje\.?/gi, 'Pasaje'],
  [/\bprol\.?/gi, 'Prolongación'],
  [/\bmalec[oó]n\b/gi, 'Malecón'],
];

export function normalizeAddressText(value: string) {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[;|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function expandStreetAbbreviations(value: string) {
  return ABBREVIATIONS.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value);
}

export function stripPostalCode(value: string) {
  const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) {
    return value.replace(/\s+\d{5}\s*$/g, '').replace(/\s+/g, ' ').trim();
  }
  return parts
    .map((part, index) => (index === 0 ? part : part.replace(/\b\d{5}\b/g, ' ').replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
    .join(', ');
}

export function firstHouseNumber(value: string) {
  return value.replace(/\b(\d+)\s*[-–]\s*\d+\b/g, '$1');
}

export function streetWithoutNumber(value: string) {
  return value
    .replace(/\b\d+\s*[-–]\s*\d+\b/g, ' ')
    .replace(/\b\d+[A-Za-z]?\b/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractLocalityHint(address: string) {
  const cleaned = stripPostalCode(normalizeAddressText(address));
  const parts = cleaned.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const last = parts[parts.length - 1] ?? '';
  if (/^(per[uú]|peru)$/i.test(last)) return parts[parts.length - 2] ?? null;
  return last;
}

export function buildGeocodeQueries(context: GeocodeContext) {
  const address = expandStreetAbbreviations(stripPostalCode(normalizeAddressText(context.address)));
  const district = normalizeAddressText(context.district ?? '');
  const province = normalizeAddressText(context.province ?? '');
  const department = normalizeAddressText(context.department ?? '');
  const localityHint = extractLocalityHint(context.address);
  const locality = district || localityHint || '';
  const numbered = firstHouseNumber(address);
  const street = streetWithoutNumber(address);
  const variants = [
    joinQuery([numbered, locality, province, department, 'Perú']),
    joinQuery([numbered, province || locality, department, 'Perú']),
    joinQuery([street, locality, province, department, 'Perú']),
    joinQuery([street, locality || province, department, 'Perú']),
  ];
  return [...new Set(variants.filter((item) => item.replace(/Perú/gi, '').replace(/,/g, '').trim().length >= 3))].slice(0, 4);
}

export function buildSuggestQuery(context: GeocodeContext) {
  return buildSuggestQueries(context)[0] ?? '';
}

export function buildSuggestQueries(context: GeocodeContext) {
  const address = expandStreetAbbreviations(stripPostalCode(normalizeAddressText(context.address)));
  const district = normalizeAddressText(context.district ?? '') || extractLocalityHint(context.address) || '';
  const province = normalizeAddressText(context.province ?? '');
  const department = normalizeAddressText(context.department ?? '');
  const variants = [
    joinQuery([firstHouseNumber(address), district, province, department, 'Perú']),
    joinQuery([streetWithoutNumber(address), district, province, department, 'Perú']),
  ];
  return [...new Set(variants.filter((item) => item.replace(/Perú/gi, '').replace(/,/g, '').trim().length >= 3))].slice(0, 2);
}

function joinQuery(parts: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('es-PE');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(value);
  }
  return unique.join(', ');
}
