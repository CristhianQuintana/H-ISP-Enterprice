import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ShiftDto {
  @IsIn([1, 2])
  shiftNumber!: 1 | 2;

  @Matches(CLOCK)
  start!: string;

  @Matches(CLOCK)
  end!: string;
}

export class DayDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;

  @IsBoolean()
  working!: boolean;

  @IsOptional()
  @Matches(CLOCK)
  lunchStart?: string;

  @IsOptional()
  @Matches(CLOCK)
  lunchEnd?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShiftDto)
  shifts!: ShiftDto[];
}

export class ScheduleDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DayDto)
  days!: DayDto[];
}

export class EmployeeInsuranceDto {
  @IsIn(['ESSALUD', 'SIS', 'EPS', 'PRIVATE', 'SCTR', 'OTHER', 'NONE'])
  coverageType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  providerName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  policyNumber?: string | null;
}

export class EmployeeEmergencyContactDto {
  @IsIn([1, 2])
  slot!: 1 | 2;

  @IsString()
  @Length(1, 100)
  firstName!: string;

  @IsString()
  @Length(1, 80)
  paternalSurname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  maternalSurname?: string | null;

  @IsIn(['FATHER', 'MOTHER', 'SPOUSE', 'SIBLING', 'CHILD', 'RELATIVE', 'FRIEND', 'OTHER'])
  relationship!: string;

  @Matches(/^\+?[0-9 ()-]{7,20}$/)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string | null;
}

export class EmployeeBankAccountDto {
  @IsIn(['BCP', 'BBVA', 'SCOTIABANK', 'INTERBANK', 'BANBIF', 'PICHINCHA', 'GNB', 'FALABELLA', 'RIPLEY', 'COMERCIO', 'NACION', 'CAJA_AREQUIPA', 'CAJA_HUANCAYO', 'CAJA_PIURA', 'CAJA_CUSCO', 'CAJA_TRUJILLO', 'OTHER'])
  bankName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  otherBankName?: string | null;

  @IsIn(['SAVINGS', 'CHECKING'])
  accountType!: string;

  @Matches(/^\d{1,40}$/)
  accountNumber!: string;

  @IsIn(['PEN', 'USD'])
  currency!: string;

  @IsOptional()
  @Matches(/^\d{20}$/)
  cci?: string | null;
}

export class EmployeeSensitiveDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => EmployeeInsuranceDto)
  insurance?: EmployeeInsuranceDto | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => EmployeeEmergencyContactDto)
  emergencyContacts?: EmployeeEmergencyContactDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => EmployeeBankAccountDto)
  bankAccount?: EmployeeBankAccountDto | null;
}

export class EmployeeDto {
  @IsUUID()
  companyId!: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsIn(['DNI', 'CE'])
  documentType!: 'DNI' | 'CE';

  @IsString()
  @Length(1, 30)
  documentNumber!: string;

  @IsString()
  @Length(1, 100)
  firstName!: string;

  @IsString()
  @MaxLength(80)
  paternalSurname!: string;

  @IsString()
  @MaxLength(80)
  maternalSurname!: string;

  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @IsOptional()
  @IsIn(['M', 'F'])
  sex?: 'M' | 'F';

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  personalEmail?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  corporateEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  personalPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  corporatePhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressSecondary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  locationDepartment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  locationProvince?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  locationDistrict?: string;

  @IsOptional()
  @Matches(/^\d{11}$/)
  taxId?: string;

  @IsString()
  @Length(1, 120)
  jobTitle!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsUUID()
  areaId?: string | null;

  @IsOptional()
  @IsDateString()
  employmentStartDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employmentType?: string;

  @IsOptional()
  @IsDateString()
  temporaryStartDate?: string;

  @IsOptional()
  @IsDateString()
  temporaryEndDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  workModality?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  workStartTime?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  workEndTime?: string;

  @IsOptional()
  @IsBoolean()
  nightShift?: boolean;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(',', '.') : value)
  @Matches(/^\d+(\.\d{1,2})?$/)
  salaryAmount?: string;

  @IsOptional()
  @IsIn(['PEN', 'USD'])
  salaryCurrency?: 'PEN' | 'USD';

  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'])
  employmentStatus!: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'TERMINATED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleDto)
  schedule?: ScheduleDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => EmployeeSensitiveDto)
  sensitive?: EmployeeSensitiveDto;
}

export class DniLookupDto {
  @Matches(/^\d{8}$/)
  documentNumber!: string;
}

export class RucLookupDto {
  @Matches(/^\d{11}$/)
  taxId!: string;
}

export class EmployeeBulkDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  ids!: string[];

  @IsIn(['ACTIVE', 'INACTIVE'])
  employmentStatus!: 'ACTIVE' | 'INACTIVE';
}
