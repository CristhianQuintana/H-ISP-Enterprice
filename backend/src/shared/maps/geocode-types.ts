export type GeocodePrecision = 'exact' | 'street' | 'locality' | 'approximate';

export type GeocodeResult = {
  latitude: number;
  longitude: number;
  formattedAddress: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  locationType: string | null;
  partialMatch: boolean;
  reliable: boolean;
  precision: GeocodePrecision;
};

export type GeocodeLookup = GeocodeResult & {
  ambiguous: boolean;
  candidates: GeocodeResult[];
  provider: 'google' | 'openstreetmap';
  queryUsed: string;
  precisionNote: string | null;
};

export type GeocodeContext = {
  address: string;
  district?: string | null;
  province?: string | null;
  department?: string | null;
};
