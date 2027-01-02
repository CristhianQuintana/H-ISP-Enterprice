import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { REMINDER_LIMITS } from './reminder-rules';

export class ReminderMomentDto {
  @IsOptional() @IsUUID() id?: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(3650) amount!: number;
  @IsIn(['DAY', 'WEEK', 'MONTH']) unit!: 'DAY' | 'WEEK' | 'MONTH';
  @IsIn(['BEFORE', 'AFTER', 'SAME']) direction!: 'BEFORE' | 'AFTER' | 'SAME';
  @IsOptional() @IsIn(['BEFORE', 'SAME', 'AFTER']) templateContext?: 'BEFORE' | 'SAME' | 'AFTER';
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.messageMax) messageBody?: string;
}

export class AudienceFiltersDto {
  @IsOptional() @IsIn(['ACTIVE', 'ALL', 'DEBT', 'SUSPENDED']) status?: 'ACTIVE' | 'ALL' | 'DEBT' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(80) service?: string;
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @IsString() @MaxLength(80) district?: string;
}

export class ReminderDto {
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @IsIn(['ALERT', 'REMINDER']) kind?: 'ALERT' | 'REMINDER';
  @IsString() @MaxLength(REMINDER_LIMITS.nameMax) name!: string;
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.descriptionMax) description?: string;
  @IsIn(['RECEIPT_DUE', 'RECEIPT_OVERDUE', 'INSTALLATION_SCHEDULED', 'MAINTENANCE_SCHEDULED', 'CONTRACT_EXPIRY', 'CUSTOM', 'ALERT']) eventCode!: string;
  @IsUUID() whatsappSessionId!: string;
  @IsIn(['GROUP', 'MANUAL']) recipientMode!: 'GROUP' | 'MANUAL';
  @IsOptional() @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType?: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
  @IsOptional() @IsArray() @ArrayMaxSize(2000) @IsUUID(undefined, { each: true }) customerIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(REMINDER_LIMITS.momentsMax) @ValidateNested({ each: true }) @Type(() => ReminderMomentDto)
  moments?: ReminderMomentDto[];
  @IsString() @MaxLength(REMINDER_LIMITS.messageMax) messageBody!: string;
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.messageMax) templateBefore?: string;
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.messageMax) templateSameDay?: string;
  @IsOptional() @IsString() @MaxLength(REMINDER_LIMITS.messageMax) templateAfter?: string;
  @IsOptional() @IsIn(['OBLIGATION_DUE_ON', 'SERVICE_BILLING_DATE', 'SERVICE_VALID_UNTIL', 'SERVICE_ACTIVATED_ON', 'WORK_ORDER_SCHEDULED', 'CONTRACT_ENDS_ON'])
  dateSource?: string;
  @IsOptional() @IsString() @MaxLength(120) customEventName?: string;
  @IsOptional() @IsString() @MaxLength(240) customEventDescription?: string;
  @IsOptional() @IsString() @MaxLength(40) customEventAt?: string;
  @IsOptional() @IsString() @MaxLength(40) scheduledAt?: string;
  @IsOptional() @IsBoolean() activate?: boolean;
  @IsOptional() @IsBoolean() attachImage?: boolean;
  @IsOptional() @IsBoolean() repeatMonthly?: boolean;
}

export class ReminderStatusDto {
  @IsIn(['ACTIVE', 'PAUSED', 'DRAFT', 'ARCHIVED', 'PENDING_SEND', 'CANCELLED']) status!: 'ACTIVE' | 'PAUSED' | 'DRAFT' | 'ARCHIVED' | 'PENDING_SEND' | 'CANCELLED';
}

export class RecipientCountDto {
  @IsOptional() @IsUUID() companyId?: string;
  @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType!: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
}

export class ReminderPreviewDto {
  @IsIn(['RECEIPT_DUE', 'RECEIPT_OVERDUE', 'INSTALLATION_SCHEDULED', 'MAINTENANCE_SCHEDULED', 'CONTRACT_EXPIRY', 'CUSTOM', 'ALERT']) eventCode!: string;
  @IsString() @MaxLength(REMINDER_LIMITS.messageMax) messageBody!: string;
  @IsOptional() @IsIn(['GROUP', 'MANUAL']) recipientMode?: 'GROUP' | 'MANUAL';
  @IsOptional() @IsIn(['ALL', 'DOMESTIC', 'CORPORATE']) audienceType?: 'ALL' | 'DOMESTIC' | 'CORPORATE';
  @IsOptional() @ValidateNested() @Type(() => AudienceFiltersDto) audienceFilters?: AudienceFiltersDto;
  @IsOptional() @IsArray() @ArrayMaxSize(2000) @IsUUID(undefined, { each: true }) customerIds?: string[];
  @IsOptional() @IsUUID() companyId?: string;
}
