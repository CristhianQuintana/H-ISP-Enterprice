import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PayrollConceptDto {
  @IsIn(['EARNING', 'DEDUCTION'])
  conceptType!: 'EARNING' | 'DEDUCTION';

  @IsString()
  @MaxLength(200)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  quantity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unitAmount?: string;

  @IsString()
  @MaxLength(20)
  lineAmount!: string;
}

export class PayrollSettlementDto {
  @IsUUID()
  companyId!: string;

  @IsUUID()
  employeeId!: string;

  @IsIn(['MONTHLY', 'BIWEEKLY', 'DAILY', 'HOURLY', 'SPECIAL'])
  periodType!: 'MONTHLY' | 'BIWEEKLY' | 'DAILY' | 'HOURLY' | 'SPECIAL';

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  periodYear!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  periodMonth!: number;

  @IsOptional()
  @IsIn(['FIRST', 'SECOND'])
  periodHalf?: 'FIRST' | 'SECOND';

  @IsOptional()
  @IsDateString()
  admissionDate?: string;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsIn(['PEN', 'USD'])
  currency!: 'PEN' | 'USD';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  workSchedule?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  dailyRate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  hourlyRate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observations?: string;

  @IsOptional()
  @IsBoolean()
  complementary?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  justification?: string;

  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => PayrollConceptDto)
  concepts!: PayrollConceptDto[];

  @IsOptional()
  @IsIn(['DRAFT', 'PENDING'])
  status?: 'DRAFT' | 'PENDING';

  @IsOptional()
  @IsDateString()
  expectedUpdatedAt?: string;
}

export class SettlementExportDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  settlementIds!: string[];
}

export class PayrollPayDto {
  @IsOptional()
  @IsDateString()
  paidOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CashBoxExportDto {
  @IsUUID()
  companyId!: string;

  @IsUUID()
  expenseCompanyId!: string;

  @IsString()
  @MaxLength(40)
  requestNumber!: string;

  @IsString()
  @MaxLength(200)
  administrativeUnit!: string;

  @IsString()
  @MaxLength(200)
  fundResponsible!: string;

  @IsDateString()
  requestDate!: string;

  @IsString()
  @MaxLength(80)
  periodLabel!: string;

  @IsIn(['OPENING', 'REPLENISHMENT', 'CLOSING'])
  requestType!: 'OPENING' | 'REPLENISHMENT' | 'CLOSING';

  @IsString()
  @MaxLength(300)
  requestDescription!: string;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  expenseYear!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  expenseMonth!: number;

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  settlementIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observations?: string;
}
