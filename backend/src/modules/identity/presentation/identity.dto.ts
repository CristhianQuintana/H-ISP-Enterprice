import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class MobileDeviceDto {
  @IsString()
  @MaxLength(80)
  installId!: string;

  @IsString()
  @MaxLength(20)
  platform!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  appVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  macAddress?: string;
}

export class LoginDto {
  @ValidateIf((body: LoginDto) => !body.dni)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ValidateIf((body: LoginDto) => !body.email)
  @IsString()
  @Matches(/^\d{8}$/)
  dni?: string;

  @IsString()
  @Length(1, 128)
  password!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => MobileDeviceDto)
  device?: MobileDeviceDto;
}

export class VerifyLoginDto {
  @IsUUID()
  challengeId!: string;

  @Matches(/^\d{6}$/)
  code!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => MobileDeviceDto)
  device?: MobileDeviceDto;
}

export class ResendCodeDto {
  @IsUUID()
  challengeId!: string;
}

export class SelectCompanyDto {
  @IsUUID()
  companyId!: string;
}

export class CreateCompanyDto {
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{2,30}$/)
  code?: string;

  @IsString()
  @Length(2, 200)
  legalName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tradeName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxId?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  ubigeo?: string;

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
  @IsString()
  @MaxLength(80)
  taxpayerStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxpayerCondition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  taxpayerType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  retentionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  perceptionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  fuelPerceptionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  goodTaxpayer?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  @Length(2, 200)
  legalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tradeName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxId?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  ubigeo?: string;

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
  @IsString()
  @MaxLength(80)
  taxpayerStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxpayerCondition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  taxpayerType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  retentionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  perceptionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  fuelPerceptionAgent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  goodTaxpayer?: string | null;

  @IsOptional()
  @IsIn(['SANDBOX', 'PRODUCTION'])
  billingEnvironment?: 'SANDBOX' | 'PRODUCTION';

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CompanyRucLookupDto {
  @Matches(/^\d{11}$/)
  taxId!: string;
}

export class CompanyTaxCredentialDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  solUser?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  solSecret?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  certificatePassword?: string;
}

export class CreateUserDto {
  @IsUUID()
  employeeId!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ValidateIf((value: CreateUserDto) => value.companyId !== undefined || value.companyIds === undefined)
  @IsUUID()
  companyId?: string;

  @ValidateIf((value: CreateUserDto) => value.companyIds !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  companyIds?: string[];

  @ValidateIf((value: CreateUserDto) => value.defaultCompanyId !== undefined)
  @IsUUID()
  defaultCompanyId?: string;

  @ValidateIf((value: CreateUserDto) => value.roleCode !== undefined || value.roleId === undefined)
  @IsString()
  @Matches(/^[a-z_]+$/)
  roleCode?: string;

  @ValidateIf((value: CreateUserDto) => value.roleId !== undefined)
  @IsUUID()
  roleId?: string;

  @ValidateIf((value: CreateUserDto) => value.permissions !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  permissions?: string[];

  @ValidateIf((value: CreateUserDto) => value.credentialMode !== undefined)
  @IsIn(['invitation', 'admin_password'])
  credentialMode?: 'invitation' | 'admin_password';

  @ValidateIf((value: CreateUserDto) => value.credentialMode === 'admin_password' || value.initialPassword !== undefined)
  @IsString()
  @Length(12, 128)
  initialPassword?: string;

  @ValidateIf((value: CreateUserDto) => value.credentialMode === 'admin_password' || value.confirmPassword !== undefined)
  @IsString()
  @Length(1, 128)
  confirmPassword?: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 150)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AcceptInvitationDto {
  @IsString()
  @Length(20, 200)
  token!: string;

  @IsString()
  @Length(12, 128)
  password!: string;
}

export class AssignAccessDto {
  @IsUUID()
  companyId!: string;

  @IsString()
  @Length(2, 50)
  roleCode!: string;
}

export class BulkUsersDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  userIds!: string[];

  @IsIn(['activate', 'deactivate', 'assign_role'])
  action!: 'activate' | 'deactivate' | 'assign_role';

  @ValidateIf((value: BulkUsersDto) => value.action === 'assign_role')
  @IsUUID()
  companyId?: string;

  @ValidateIf((value: BulkUsersDto) => value.action === 'assign_role')
  @Matches(/^[a-z_]+$/)
  roleCode?: string;
}

export class UpdateSessionPolicyDto {
  @IsIn(['IDLE_TIMEOUT', 'ABSOLUTE_TIMEOUT'])
  sessionPolicy!: 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT';

  @IsOptional()
  @IsInt()
  @IsIn([15, 30, 60, 120, 240, 1440])
  idleTimeoutMinutes?: number;

  @IsOptional()
  @IsInt()
  @IsIn([60, 240, 480, 720, 1440, 10080, 43200])
  absoluteTimeoutMinutes?: number;
}

export class UpdateGeneralSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  language?: string;

  @IsOptional()
  @IsIn(['IDLE_TIMEOUT', 'ABSOLUTE_TIMEOUT'])
  sessionPolicy?: 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT';

  @IsOptional()
  @IsInt()
  @IsIn([15, 30, 60, 120, 240, 1440])
  idleTimeoutMinutes?: number;

  @IsOptional()
  @IsInt()
  @IsIn([60, 240, 480, 720, 1440, 10080, 43200])
  absoluteTimeoutMinutes?: number;

  @IsOptional()
  @IsBoolean()
  internalNotificationsEnabled?: boolean;
}

export class ResetPasswordDto {
  @IsString()
  @Length(12, 128)
  password!: string;

  @IsOptional()
  @IsString()
  @Length(12, 128)
  confirmPassword?: string;
}

export class FormDraftDto {
  @IsInt()
  @Min(0)
  @Max(10)
  step!: number;

  @IsObject()
  payload!: Record<string, unknown>;
}
