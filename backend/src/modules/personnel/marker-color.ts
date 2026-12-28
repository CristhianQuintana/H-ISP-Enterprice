export const EMPLOYEE_MARKER_PALETTE = [
  '#2877c7',
  '#168f96',
  '#8b63c7',
  '#d99a32',
  '#15966e',
  '#c95d67',
  '#22a6a1',
  '#ba7c4a',
  '#6378c8',
  '#bd659b',
] as const;

export function markerColorFromSeed(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return EMPLOYEE_MARKER_PALETTE[hash % EMPLOYEE_MARKER_PALETTE.length] ?? EMPLOYEE_MARKER_PALETTE[0];
}

export function allocateMarkerColor(used: Iterable<string | null | undefined>, seed: string): string {
  const taken = new Set(
    [...used]
      .map((value) => value?.trim().toLowerCase())
      .filter((value): value is string => Boolean(value)),
  );
  const unused = EMPLOYEE_MARKER_PALETTE.find((color) => !taken.has(color));
  return unused ?? markerColorFromSeed(seed);
}

export function resolveMarkerColor(color: string | null | undefined, seed: string): string {
  const normalized = color?.trim().toLowerCase() ?? '';
  if (/^#[0-9a-f]{6}$/.test(normalized)) return normalized;
  return markerColorFromSeed(seed);
}
