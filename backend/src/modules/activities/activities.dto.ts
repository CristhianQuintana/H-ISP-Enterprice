import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const CATEGORIES = ['MANUAL', 'INTERNAL', 'PAYMENT', 'CONTRACT', 'SERVICE'] as const;
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
const AUDIENCES = ['STAFF', 'CUSTOMER', 'SUPPLIER', 'EXTERNAL'] as const;
const RECIPIENT_MODES = ['INDIVIDUAL', 'GROUP'] as const;
const RECURRENCES = ['NONE', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM'] as const;
const SCOPES = ['NONE', 'SINGLE', 'FILTERED', 'ALL'] as const;
const MODULES = ['clients', 'contracts', 'suppliers', 'workorders', 'nodes', 'billing'] as const;
const STATUSES = ['PENDING', 'IN_PROGRESS', 'DONE', 'CANCELLED', 'OVERDUE'] as const;
const CHANNELS = ['SYSTEM', 'EMAIL', 'WHATSAPP'] as const;
const RESOLUTIONS = ['FIXED', 'DYNAMIC'] as const;

export class ActivityRecipientInputDto {
  @IsIn(['STAFF', 'CUSTOMER', 'SUPPLIER', 'EXTERNAL'])
  recipientType!: string;

  @IsOptional()
  @IsUUID()
  recipientId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  displayName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  roleLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  areaLabel?: string;
}

export class CreateActivityDto {
  @IsUUID()
  companyId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsIn(CATEGORIES)
  category!: string;

  @IsIn(PRIORITIES)
  priority!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(10)
  startDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  startTime?: string;

  @IsBoolean()
  allDay!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsIn(RECURRENCES)
  recurrenceRule!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  recurrenceUntil?: string;

  @IsOptional()
  @IsUUID()
  responsibleAreaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  responsibleAreaLabel?: string;

  @IsIn(AUDIENCES)
  audienceType!: string;

  @IsIn(RECIPIENT_MODES)
  recipientMode!: string;

  @IsOptional()
  @IsIn(RESOLUTIONS)
  segmentResolution?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActivityRecipientInputDto)
  @ArrayMaxSize(500)
  recipients!: ActivityRecipientInputDto[];

  @IsOptional()
  @IsObject()
  recipientFilters?: Record<string, string>;

  @IsArray()
  @IsIn(CHANNELS, { each: true })
  channels!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(250)
  emailSubject?: string;

  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  leadMinutes!: number[];

  @IsOptional()
  @IsIn([...MODULES, ''])
  sourceModule?: string;

  @IsIn(SCOPES)
  sourceScope!: string;

  @IsOptional()
  @IsUUID()
  sourceRecordId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  sourceRecordLabel?: string;

  @IsOptional()
  @IsObject()
  sourceFilters?: Record<string, string>;

  @IsOptional()
  @IsIn(STATUSES)
  status?: string;
}

export class UpdateActivityDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsIn(CATEGORIES)
  category?: string;

  @IsOptional()
  @IsIn(PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(10)
  startDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  startTime?: string | null;

  @IsOptional()
  @IsBoolean()
  allDay?: boolean;

  @IsOptional()
  @IsIn(RECURRENCES)
  recurrenceRule?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  recurrenceUntil?: string | null;

  @IsOptional()
  @IsUUID()
  responsibleAreaId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  responsibleAreaLabel?: string | null;

  @IsOptional()
  @IsIn(AUDIENCES)
  audienceType?: string;

  @IsOptional()
  @IsIn(RECIPIENT_MODES)
  recipientMode?: string;

  @IsOptional()
  @IsIn(RESOLUTIONS)
  segmentResolution?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActivityRecipientInputDto)
  @ArrayMaxSize(500)
  recipients?: ActivityRecipientInputDto[];

  @IsOptional()
  @IsObject()
  recipientFilters?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsIn(CHANNELS, { each: true })
  channels?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(250)
  emailSubject?: string | null;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  leadMinutes?: number[];

  @IsOptional()
  @IsIn([...MODULES, ''])
  sourceModule?: string | null;

  @IsOptional()
  @IsIn(SCOPES)
  sourceScope?: string;

  @IsOptional()
  @IsUUID()
  sourceRecordId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  sourceRecordLabel?: string | null;

  @IsOptional()
  @IsObject()
  sourceFilters?: Record<string, string>;

  @IsOptional()
  @IsIn(STATUSES)
  status?: string;
}

export class UpdateActivityStatusDto {
  @IsIn(STATUSES)
  status!: string;
}

export class PreviewSegmentDto {
  @IsUUID()
  companyId!: string;

  @IsIn(['recipients', 'module'])
  kind!: string;

  @IsIn([...AUDIENCES, 'MODULE'])
  targetType!: string;

  @IsOptional()
  @IsIn(MODULES)
  module?: string;

  @IsObject()
  filters!: Record<string, string>;
}
