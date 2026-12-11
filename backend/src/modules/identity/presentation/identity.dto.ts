import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(1, 128)
  password!: string;
}

export class VerifyLoginDto {
  @IsUUID()
  challengeId!: string;

  @Matches(/^\d{6}$/)
  code!: string;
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
  @Matches(/^[A-Za-z0-9_-]{2,30}$/)
  code!: string;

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
  @IsBoolean()
  isActive?: boolean;
}

export class CreateUserDto {
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @IsString()
  @Length(1, 150)
  lastName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsUUID()
  companyId!: string;

  @Matches(/^[a-z_]+$/)
  roleCode!: string;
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

export class UpdateSessionPolicyDto {
  @IsInt()
  @Min(3)
  @Max(1440)
  minutes!: number;
}

export class ResetPasswordDto {
  @IsString()
  @Length(12, 128)
  password!: string;
}
