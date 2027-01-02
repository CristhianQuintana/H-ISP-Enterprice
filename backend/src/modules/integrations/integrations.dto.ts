import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateWhatsAppPairingDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phoneNumber!: string;

  @IsUUID()
  companyId!: string;

  @IsUUID()
  areaId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;
}

export class UpdateWhatsAppConnectionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phoneNumber!: string;

  @IsUUID()
  companyId!: string;

  @IsUUID()
  areaId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;
}
