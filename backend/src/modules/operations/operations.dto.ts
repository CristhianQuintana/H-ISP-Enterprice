import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ServiceTypeDto {
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 40) code!: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ServicePlanDto {
  @IsUUID() companyId!: string;
  @IsOptional() @IsUUID() serviceTypeId?: string;
  @IsString() @Length(1, 40) code!: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(40) capacity?: string;
  @IsOptional() @IsString() @MaxLength(20) capacityUnit?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) currency?: string;
  @IsOptional() @IsString() @MaxLength(16) installationPrice?: string;
  @IsOptional() @IsString() @MaxLength(16) rentPrice?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() @MaxLength(10) validFrom?: string;
  @IsOptional() @IsString() @MaxLength(10) validUntil?: string;
}

export class AgreementDto {
  @IsUUID() companyId!: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsString() @Length(1, 40) code!: string;
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(80) agreementType?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(200) locationLabel?: string;
  @IsOptional() @IsString() @MaxLength(120) nodeLabel?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsString() @MaxLength(10) startsOn?: string;
  @IsOptional() @IsString() @MaxLength(10) endsOn?: string;
  @IsOptional() @IsString() @MaxLength(150) responsible?: string;
  @IsOptional() @IsString() @MaxLength(4000) conditions?: string;
}

export class ContractDto {
  @IsUUID() companyId!: string;
  @IsUUID() customerId!: string;
  @IsString() @Length(1, 60) code!: string;
  @IsIn(['DIRECT_PURCHASE', 'PROCUREMENT', 'TENDER']) modality!: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsString() @MaxLength(10) signedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) startsOn?: string;
  @IsOptional() @IsString() @MaxLength(10) endsOn?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) currency?: string;
  @IsOptional() @IsString() @MaxLength(20) amount?: string;
  @IsOptional() @IsString() @MaxLength(2000) paymentTerms?: string;
  @IsOptional() @IsString() @MaxLength(20) exchangeRate?: string;
  @IsOptional() @IsString() @MaxLength(150) internalResponsible?: string;
  @IsOptional() @IsString() @MaxLength(4000) presentationNote?: string;
  @IsOptional() @IsString() @MaxLength(4000) requirementsNote?: string;
  @IsOptional() @IsString() @MaxLength(4000) economicProposalNote?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(3650) installationBusinessDays?: number;
  @IsOptional() @IsString() @MaxLength(10) deadlineStartsOn?: string;
  @IsOptional() @IsString() @MaxLength(10) deadlineTargetOn?: string;
  @IsOptional() @IsIn(['NEW_CORPORATE', 'RETURNING_CORPORATE', '']) corporateFlow?: string;
  @IsOptional() @IsString() @MaxLength(4000) observations?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) @ArrayMaxSize(50) serviceIds?: string[];
}

export class ContractStageDto {
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(80) stageType?: string;
  @IsOptional() @IsString() @MaxLength(10) occurredOn?: string;
  @IsOptional() @IsString() @MaxLength(150) responsible?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsString() @MaxLength(2000) result?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(999) sortOrder?: number;
}

export class WorkOrderDto {
  @IsUUID() companyId!: string;
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() serviceId?: string;
  @IsOptional() @IsUUID() contractId?: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsIn(['INSTALLATION', 'MAINTENANCE', 'REMOVAL', 'OTHER']) workType!: string;
  @IsOptional() @IsString() @MaxLength(2000) address?: string;
  @IsOptional() @IsString() @MaxLength(20) latitude?: string;
  @IsOptional() @IsString() @MaxLength(20) longitude?: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @IsString() @MaxLength(2000) expectedResult?: string;
  @IsOptional() @IsString() @MaxLength(40) priority?: string;
  @IsOptional() @IsString() @MaxLength(10) scheduledOn?: string;
  @IsOptional() @IsString() @MaxLength(10) dueOn?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsUUID() supervisorEmployeeId?: string;
  @IsOptional() @IsString() @MaxLength(4000) observations?: string;
}

export class WorkTaskDto {
  @IsString() @Length(1, 200) title!: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @IsString() @MaxLength(2000) expectedResult?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsString() @MaxLength(40) scheduledAt?: string;
  @IsOptional() @IsString() @MaxLength(40) dueAt?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) @ArrayMaxSize(20) employeeIds?: string[];
  @IsOptional() @IsUUID() primaryEmployeeId?: string;
}

class TaskAssigneeDto {
  @IsUUID() employeeId!: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

class TaskChecklistDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(40) items?: string[];
}

class TaskEvidenceRequirementDto {
  @IsIn(['ARRIVAL', 'INITIAL', 'PROCESS', 'CLOSURE']) stage!: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(20) requiredCount!: number;
}

export class RegisterTaskDto {
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 200) title!: string;
  @IsIn([
    'INSTALLATION',
    'PREVENTIVE_MAINTENANCE',
    'CORRECTIVE_MAINTENANCE',
    'INCIDENT',
    'INSPECTION',
    'ADMINISTRATIVE',
    'OTHER',
  ])
  taskType!: string;
  @IsString() @Length(1, 8000) description!: string;
  @IsOptional() @IsString() @MaxLength(4000) expectedResult?: string;
  @IsOptional() @IsString() @MaxLength(4000) internalNotes?: string;
  @IsOptional() @IsUUID() customerId?: string | null;
  @IsOptional() @IsUUID() workOrderId?: string | null;
  @IsOptional() @IsUUID() predecessorTaskId?: string | null;
  @IsOptional() @IsIn(['URGENT', 'HIGH', 'NORMAL', 'LOW']) priority?: string;
  @IsOptional() @IsIn(['PENDING', 'IN_PROGRESS']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) progress?: number;
  @IsString() @MaxLength(40) scheduledAt!: string;
  @IsString() @MaxLength(40) dueAt!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => TaskAssigneeDto) assignees?: TaskAssigneeDto[];
  @IsOptional() @ValidateNested() @Type(() => TaskChecklistDto) checklist?: TaskChecklistDto;
  @IsOptional() @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => TaskEvidenceRequirementDto) evidenceRequirements?: TaskEvidenceRequirementDto[];
}

export class UpdateTaskDto {
  @IsString() @Length(1, 200) title!: string;
  @IsIn([
    'INSTALLATION',
    'PREVENTIVE_MAINTENANCE',
    'CORRECTIVE_MAINTENANCE',
    'INCIDENT',
    'INSPECTION',
    'ADMINISTRATIVE',
    'OTHER',
  ])
  taskType!: string;
  @IsString() @Length(1, 8000) description!: string;
  @IsOptional() @IsString() @MaxLength(4000) expectedResult?: string;
  @IsOptional() @IsString() @MaxLength(4000) internalNotes?: string;
  @IsOptional() @IsUUID() customerId?: string | null;
  @IsOptional() @IsUUID() workOrderId?: string | null;
  @IsOptional() @IsUUID() predecessorTaskId?: string | null;
  @IsOptional() @IsIn(['URGENT', 'HIGH', 'NORMAL', 'LOW']) priority?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) progress?: number;
  @IsString() @MaxLength(40) scheduledAt!: string;
  @IsString() @MaxLength(40) dueAt!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => TaskAssigneeDto) assignees?: TaskAssigneeDto[];
  @IsOptional() @ValidateNested() @Type(() => TaskChecklistDto) checklist?: TaskChecklistDto;
  @IsOptional() @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => TaskEvidenceRequirementDto) evidenceRequirements?: TaskEvidenceRequirementDto[];
}

export class TaskStatusDto {
  @IsString() @Length(1, 40) status!: string;
  @IsOptional() @IsString() @MaxLength(2000) observation?: string;
}

export class TaskApprovalDto {
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class ReportQueryDto {
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) companyIds?: string[];
  @IsOptional() @IsString() @MaxLength(10) from?: string;
  @IsOptional() @IsString() @MaxLength(10) to?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsIn(['csv', 'pdf', 'json']) format?: string;
}
