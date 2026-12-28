import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const CATALOG_CATEGORIES = ['Conectividad', 'Televisión', 'Telefonía', 'Paquete combinado', 'Otros'] as const;
export const CATALOG_SEGMENTS = ['DOMESTIC', 'CORPORATE', 'BOTH'] as const;
export const CATALOG_PERIODS = ['MONTHLY', 'WEEKLY', 'YEARLY', 'ONE_TIME'] as const;
export const CATALOG_UNITS = ['Kbps', 'Mbps', 'Gbps', 'Canales', 'Dispositivos', 'Líneas', 'Minutos', 'No aplica'] as const;

export class CatalogPlanDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @Length(1, 120) name!: string;
  @IsIn(CATALOG_SEGMENTS) segment!: (typeof CATALOG_SEGMENTS)[number];
  @IsOptional() @IsString() @MaxLength(40) capacity?: string;
  @IsOptional() @IsIn([...CATALOG_UNITS, '']) capacityUnit?: string;
  @IsOptional() @IsString() @MaxLength(80) technology?: string;
  @IsOptional() @IsString() @MaxLength(16) installationPrice?: string;
  @IsString() @MaxLength(16) recurringPrice!: string;
  @IsIn(['PEN', 'USD']) currency!: 'PEN' | 'USD';
  @IsIn(CATALOG_PERIODS) billingPeriod!: (typeof CATALOG_PERIODS)[number];
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CatalogServiceDto {
  @IsUUID() companyId!: string;
  @IsString() @Length(2, 120) name!: string;
  @IsIn(CATALOG_CATEGORIES) category!: (typeof CATALOG_CATEGORIES)[number];
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => CatalogPlanDto)
  plans!: CatalogPlanDto[];
}
