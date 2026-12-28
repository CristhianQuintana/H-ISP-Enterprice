import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength, ValidateNested } from 'class-validator';

export class MovementOutItemDto {
  @IsUUID() productId!: string;
  @IsString() @Length(1, 16) quantity!: string;
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
  @IsOptional() @IsString() @MaxLength(80) qrCode?: string;
}

export class MovementOutDto {
  @IsUUID() companyId!: string;
  @IsUUID() warehouseId!: string;
  @IsOptional() @IsString() movementAt?: string;
  @IsIn(['ASSIGNMENT', 'OPERATIONAL', 'INSTALLATION', 'LOAN', 'CONSUMPTION', 'TRANSFER', 'WRITE_OFF'])
  reason!: 'ASSIGNMENT' | 'OPERATIONAL' | 'INSTALLATION' | 'LOAN' | 'CONSUMPTION' | 'TRANSFER' | 'WRITE_OFF';
  @IsOptional() @IsIn(['WEB', 'MOBILE']) origin?: 'WEB' | 'MOBILE';
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) responsibleIds?: string[];
  @IsOptional() @IsString() @MaxLength(80) destination?: string;
  @IsOptional() @IsString() @MaxLength(200) destinationDetail?: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsBoolean() requiresReturn?: boolean;
  @IsOptional() @IsString() expectedReturnAt?: string;
  @IsOptional() @IsString() @MaxLength(80) idempotencyKey?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => MovementOutItemDto)
  items!: MovementOutItemDto[];
}

export class MovementReturnItemDto {
  @IsUUID() sourceItemId!: string;
  @IsString() @Length(1, 16) quantity!: string;
  @IsIn(['OPERATIVE', 'OBSERVATIONS', 'DAMAGED']) condition!: 'OPERATIVE' | 'OBSERVATIONS' | 'DAMAGED';
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
}

export class MovementReturnDto {
  @IsUUID() companyId!: string;
  @IsUUID() sourceMovementId!: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsString() movementAt?: string;
  @IsOptional() @IsIn(['WEB', 'MOBILE']) origin?: 'WEB' | 'MOBILE';
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(80) idempotencyKey?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => MovementReturnItemDto)
  items!: MovementReturnItemDto[];
}
