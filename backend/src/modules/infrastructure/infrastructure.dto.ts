import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class GeocodeAddressDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  address!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  department?: string;
}

export class ReverseGeocodeDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;
}

function emptyToNull({ value }: { value: unknown }) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
}

function toNumber({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === '') return value === '' ? null : value;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : value;
}

function toStringArray({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
}

const NODE_TYPES = ['PRIMARY', 'DISTRIBUTION', 'ACCESS'] as const;
const NODE_STATUSES = ['ACTIVE', 'WARNING', 'INACTIVE', 'IMPLEMENTING'] as const;
const LANDLORD_KINDS = ['CUSTOMER', 'EXTERNAL'] as const;
const PROPERTY_CONDITIONS = ['RENTED', 'OWNED', 'CEDED', 'AGREEMENT', 'OTHER'] as const;
const PAYMENT_MODALITIES = ['MONTH_END', 'ADVANCE', 'AGREEMENT', 'NA'] as const;
const PERIODICITIES = ['MONTHLY', 'ONE_TIME', 'SEMIANNUAL', 'ANNUAL'] as const;

export class NetworkNodeDto {
  @IsUUID()
  companyId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @IsIn(NODE_TYPES)
  nodeType!: string;

  @IsOptional()
  @IsString()
  @IsIn(NODE_STATUSES)
  operationalStatus?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(80)
  department?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(80)
  province?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(80)
  district?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(160)
  locationReference?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(160)
  zoneLabel?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  address?: string | null;

  @IsOptional()
  @Transform(toNumber)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @Transform(toNumber)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  markerColor?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @IsIn(LANDLORD_KINDS)
  landlordKind?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  customerId?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  landlordName?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(10)
  landlordDocumentType?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(20)
  landlordDocumentNumber?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(30)
  landlordPhone?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(254)
  landlordEmail?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @IsIn(PROPERTY_CONDITIONS)
  propertyCondition?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @IsIn(PAYMENT_MODALITIES)
  paymentModality?: string | null;

  @IsOptional()
  @Transform(toNumber)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @IsIn(['PEN', 'USD'])
  currency?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @IsIn(PERIODICITIES)
  periodicity?: string | null;

  @IsOptional()
  @Transform(toStringArray)
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  coveredConcepts?: string[];

  @IsOptional()
  @Transform(emptyToNull)
  @IsDateString()
  agreementStartedOn?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsDateString()
  agreementEndedOn?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  agreementNotes?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class NetworkNodeUpdateDto extends NetworkNodeDto {
  @IsOptional()
  @IsUUID()
  declare companyId: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  declare name: string;

  @IsOptional()
  @IsString()
  @IsIn(NODE_TYPES)
  declare nodeType: string;
}

export class NetworkNodeStatusDto {
  @IsString()
  @IsIn(NODE_STATUSES)
  operationalStatus!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  reason?: string | null;
}

export class NetworkNodeListQueryDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  @IsIn([...NODE_STATUSES, ''])
  status?: string;

  @IsOptional()
  @IsString()
  @IsIn([...NODE_TYPES, ''])
  type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @IsString()
  @IsIn(['name', 'code', 'district', 'nodeType', 'operationalStatus', 'updatedAt'])
  sortBy?: string;

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
