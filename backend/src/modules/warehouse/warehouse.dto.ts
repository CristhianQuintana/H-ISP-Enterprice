import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CategoryDto {
  @IsOptional() @IsUUID() id?: string;
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 50) code!: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsUUID() parentId?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class BrandDto {
  @IsOptional() @IsUUID() id?: string;
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UnitDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @Length(1, 80) name!: string;
  @IsString() @Length(1, 20) symbol!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class WarehouseDto {
  @IsOptional() @IsUUID() id?: string;
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 50) code!: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ProductDto {
  @IsOptional() @IsUUID() id?: string;
  @IsUUID() companyId!: string;
  @IsOptional() @IsString() @Length(1, 50) code?: string;
  @IsString() @Length(1, 200) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsUUID() categoryId!: string;
  @IsOptional() @IsUUID() subcategoryId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsString() @MaxLength(120) brandName?: string;
  @IsOptional() @IsString() @MaxLength(120) model?: string;
  @IsUUID() unitId!: string;
  @IsOptional() @IsString() @MaxLength(100) barcode?: string;
  @IsOptional() @IsString() @MaxLength(16) minimumStock?: string;
  @IsOptional() @IsString() @MaxLength(16) initialStock?: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsBoolean() requiresSerial?: boolean;
  @IsOptional() @IsString() @MaxLength(1500) observations?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class MovementDto {
  @IsUUID() companyId!: string;
  @IsUUID() productId!: string;
  @IsIn(['ENTRY', 'EXIT', 'RETURN', 'TRANSFER', 'ADJUSTMENT', 'WRITE_OFF']) movementType!: 'ENTRY' | 'EXIT' | 'RETURN' | 'TRANSFER' | 'ADJUSTMENT' | 'WRITE_OFF';
  @IsIn(['DRAFT', 'CONFIRMED']) status!: 'DRAFT' | 'CONFIRMED';
  @IsString() @Length(1, 16) quantity!: string;
  @IsIn(['NEW', 'USED', 'DAMAGED']) operationalStatus!: 'NEW' | 'USED' | 'DAMAGED';
  @IsOptional() @IsUUID() originId?: string;
  @IsOptional() @IsUUID() destinationId?: string;
  @IsOptional() @IsIn([1, -1]) adjustmentSign?: 1 | -1;
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
  @IsOptional() @IsUUID() technicianId?: string;
  @IsOptional() @IsUUID() taskId?: string;
  @IsOptional() @IsUUID() deviceId?: string;
  @IsOptional() @IsUUID() idempotencyKey?: string;
}
