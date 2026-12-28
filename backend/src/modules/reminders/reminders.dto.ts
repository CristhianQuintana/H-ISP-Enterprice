import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { REMINDER_LIMITS } from './reminder-rules';

export class ReminderMomentDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) amount!: number;
  @IsIn(['DAY', 'WEEK', 'MONTH']) unit!: 'DAY' | 'WEEK' | 'MONTH';
  @IsIn(['BEFORE', 'AFTER', 'SAME']) direction!: 'BEFORE' | 'AFTER' | 'SAME';
}

export class AudienceFiltersDto {
  @IsOptional() @IsIn(['ACTIVE', 'ALL', 'DEBT', 'SUSPENDED']) status?: 'ACTIVE' | 'ALL' | 'DEBT' | 'SUSPENDED';
  @IsOptional() @IsIn(['ALL', 'INTERNET', 'IPTV', 'INTERNET_IPTV']) service?: 'ALL' | 'INTERNET' | 'IPTV' | 'INTERNET_IPTV';
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @IsString() @MaxLength(80) district?: string;
}

export class ReminderDto {
  @IsOptional() @IsUUID() companyId?: string;
  @IsString() @MaxLength(REMINDER_LIMITS.nameMax) name!: string;
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.descriptionMax) description?: string;
  @IsIn(['RECEIPT_DUE', 'RECEIPT_OVERDUE', 'INSTALLATION_SCHEDULED', 'MAINTENANCE_SCHEDULED', 'CONTRACT_EXPIRY']) eventCode!: string;
  @IsUUID() whatsappSessionId!: string;
  @IsIn(['GROUP', 'MANUAL']) recipientMode!: 'GROUP' | 'MANUAL';
  @IsOptional() @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType?: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
  @IsOptional() @IsArray() @ArrayMaxSize(2000) @IsUUID(undefined, { each: true }) customerIds?: string[];
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(REMINDER_LIMITS.momentsMax) @ValidateNested({ each: true }) @Type(() => ReminderMomentDto)
  moments!: ReminderMomentDto[];
  @IsString() @MaxLength(REMINDER_LIMITS.messageMax) messageBody!: string;
}

export class ReminderStatusDto {
  @IsIn(['ACTIVE', 'PAUSED']) status!: 'ACTIVE' | 'PAUSED';
}

export class RecipientCountDto {
  @IsOptional() @IsUUID() companyId?: string;
  @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType!: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
}

export class ReminderPreviewDto {
  @IsIn(['RECEIPT_DUE', 'RECEIPT_OVERDUE', 'INSTALLATION_SCHEDULED', 'MAINTENANCE_SCHEDULED', 'CONTRACT_EXPIRY']) eventCode!: string;
  @IsString() @MaxLength(REMINDER_LIMITS.messageMax) messageBody!: string;
  @IsOptional() @IsIn(['GROUP', 'MANUAL']) recipientMode?: 'GROUP' | 'MANUAL';
  @IsOptional() @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType?: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
  @IsOptional() @IsArray() @ArrayMaxSize(2000) @IsUUID(undefined, { each: true }) customerIds?: string[];
  @IsOptional() @IsUUID() companyId?: string;
}
