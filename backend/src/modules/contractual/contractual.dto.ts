import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const DOCUMENT_TYPES = ['CONTRACT', 'ADDENDUM', 'SERVICE_ORDER'] as const;
const CONTRACT_STATUSES = ['ACTIVE', 'DEACTIVATED', 'TERMINATED'] as const;
const FLOW_TYPES = ['DIRECT_PURCHASE', 'CONTRACTING', 'TENDER'] as const;
const ADVANCE_RULES = ['ALL_REQUIREMENTS', 'APPROVAL', 'OPTIONAL'] as const;
const APPROVAL_MODES = ['MANUAL', 'EMAIL'] as const;
const BLOCK_TYPES = [
  'INSTRUCTIONS',
  'DESCRIPTION',
  'PERSONNEL',
  'DEADLINE',
  'CHECKLIST',
  'FORM',
  'APPROVAL',
  'NOTIFICATION',
  'OBSERVATIONS',
  'FILE_UPLOAD',
] as const;

export class CommercialContractDto {
  @IsUUID()
  companyId!: string;

  @IsString()
  @Length(1, 80)
  contractNumber!: string;

  @IsString()
  @Length(1, 10)
  registrationDate!: string;

  @IsIn(DOCUMENT_TYPES)
  documentType!: (typeof DOCUMENT_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serviceOrderNumber?: string | null;

  @IsIn(CONTRACT_STATUSES)
  status!: (typeof CONTRACT_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  counterpartyName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  objectDescription?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  amount?: string | null;

  @IsOptional()
  @IsIn(['PEN', 'USD', ''])
  currency?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  internalOwnerLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  effectiveStartDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  expirationDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  documentReferences?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  internalNotes?: string | null;

  @IsOptional()
  @IsUUID()
  flowTemplateId?: string | null;

  @IsOptional()
  @IsUUID()
  flowTemplateVersionId?: string | null;
}

const COUNTERPARTY_TYPES = ['COMPANY', 'PERSON', 'PUBLIC_ENTITY'] as const;
const PROCESS_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;

export class ContractualProcessDto {
  @IsUUID()
  companyId!: string;

  @IsIn(COUNTERPARTY_TYPES)
  counterpartyType!: (typeof COUNTERPARTY_TYPES)[number];

  @IsString()
  @Length(1, 200)
  counterpartyName!: string;

  @IsString()
  @Length(8, 20)
  documentNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  contactEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string | null;

  @IsString()
  @Length(1, 400)
  objectDescription!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  initialNotes?: string | null;

  @IsIn(PROCESS_PRIORITIES)
  priority!: (typeof PROCESS_PRIORITIES)[number];

  @IsString()
  @Length(1, 10)
  startDate!: string;

  @IsUUID()
  flowTemplateId!: string;

  @IsOptional()
  @IsUUID()
  flowTemplateVersionId?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  initialOwnerIds?: string[];

  @IsOptional()
  @IsBoolean()
  asDraft?: boolean;

  @IsOptional()
  @IsBoolean()
  confirmedPrecontract?: boolean;
}

export class ContractualProcessLookupDto {
  @IsIn(['dni', 'ruc'])
  kind!: 'dni' | 'ruc';

  @IsString()
  @Length(8, 11)
  number!: string;
}

export class CommercialContractUpdateDto extends CommercialContractDto {}

export class FlowTemplateDto {
  @IsOptional()
  @IsIn(FLOW_TYPES)
  flowType?: (typeof FLOW_TYPES)[number];

  @IsString()
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class FlowTemplateUpdateDto {
  @IsOptional()
  @IsIn(FLOW_TYPES)
  flowType?: (typeof FLOW_TYPES)[number];

  @IsOptional()
  @IsString()
  @Length(1, 160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class FlowStageBlockDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsIn(BLOCK_TYPES)
  blockType!: (typeof BLOCK_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null;

  @IsInt()
  @Min(0)
  @Max(500)
  position!: number;

  @IsObject()
  configuration!: Record<string, unknown>;
}

export class FlowStageDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  defaultResponsibleRole?: string | null;

  @IsInt()
  @Min(0)
  @Max(500)
  position!: number;

  @IsIn(ADVANCE_RULES)
  advanceRule!: (typeof ADVANCE_RULES)[number];

  @IsOptional()
  @IsIn([...APPROVAL_MODES, ''])
  approvalMode?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED'])
  publishedStatus?: 'DRAFT' | 'PUBLISHED';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FlowStageBlockDto)
  blocks!: FlowStageBlockDto[];
}

export class FlowBuilderSaveDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FlowStageDto)
  stages!: FlowStageDto[];
}

export class StageExecutionDto {
  @IsOptional()
  @IsObject()
  answers?: Record<string, string | boolean | string[] | null>;

  @IsOptional()
  @IsObject()
  checklist?: Record<string, boolean>;
}

export class StagePeopleDto {
  @IsArray()
  people!: Array<{ id: string; name: string; area?: string | null; role?: string | null }>;
}

export class StageObservationDto {
  @IsString()
  @Length(1, 4000)
  text!: string;
}

export class ApprovalDecisionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
