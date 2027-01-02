import type { GeocodePrecision, GeocodeResult } from './geocode-types';

export function nominatimPrecision(locationType: string | null): GeocodePrecision {
  if (!locationType) return 'approximate';
  if (['house', 'building', 'yes'].includes(locationType)) return 'exact';
  if (['road', 'residential', 'trunk', 'secondary', 'tertiary', 'primary', 'living_street', 'pedestrian', 'unclassified'].includes(locationType)) {
    return 'street';
  }
  if (['city', 'town', 'village', 'municipality', 'suburb', 'administrative', 'city_district'].includes(locationType)) {
    return 'locality';
  }
  return 'approximate';
}

export function precisionNote(result: Pick<GeocodeResult, 'precision' | 'reliable'>) {
  if (result.precision === 'exact' && result.reliable) return null;
  if (result.precision === 'street') {
    return 'Se encontró la vía, pero no se pudo confirmar la numeración. Verifica y ajusta el marcador en el mapa.';
  }
  if (result.precision === 'locality') {
    return 'Se encontró la localidad o zona general, no el predio exacto. Ajusta el marcador en el mapa.';
  }
  return 'La coincidencia es aproximada. Verifica y ajusta el marcador en el mapa.';
}
