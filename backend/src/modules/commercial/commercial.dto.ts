import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';

export class CustomerDto {
  @IsUUID()
  companyId!: string;

  @IsIn(['DOMESTIC', 'CORPORATE'])
  customerType!: 'DOMESTIC' | 'CORPORATE';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  displayName?: string;

  @IsOptional() @IsString() @MaxLength(120) givenNames?: string;
  @IsOptional() @IsString() @MaxLength(80) paternalSurname?: string;
  @IsOptional() @IsString() @MaxLength(80) maternalSurname?: string;
  @IsOptional() @IsString() @MaxLength(10) birthDate?: string;
  @IsOptional() @IsIn(['FEMALE', 'MALE', 'UNDISCLOSED', '']) sex?: string;
  @IsOptional() @IsString() @MaxLength(200) tradeName?: string;
  @IsOptional() @IsString() @MaxLength(80) sunatCondition?: string;
  @IsOptional() @IsString() @MaxLength(80) sunatStatus?: string;
  @IsOptional() @IsString() @MaxLength(200) legalRepresentativeName?: string;
  @IsOptional() @IsString() @MaxLength(20) legalRepresentativeDocument?: string;
  @IsOptional() @IsString() @MaxLength(30) alternatePhone?: string;
  @IsOptional() @IsString() @MaxLength(500) billingReference?: string;
  @IsOptional() @IsString() @MaxLength(500) installationReference?: string;

  @IsIn(['DNI', 'RUC', 'CE'])
  documentType!: 'DNI' | 'RUC' | 'CE';

  @IsString()
  @Length(1, 20)
  documentNumber!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) billingAddress?: string;
  @IsOptional() @IsString() @MaxLength(500) installationAddress?: string;
  @IsOptional() @IsString() @MaxLength(80) zone?: string;
  @IsOptional() @IsString() @MaxLength(80) district?: string;
  @IsOptional() @IsString() @MaxLength(80) province?: string;
  @IsOptional() @IsString() @MaxLength(80) department?: string;
  @IsOptional() @IsString() @MaxLength(20) latitude?: string;
  @IsOptional() @IsString() @MaxLength(20) longitude?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsIn(['STANDARD', 'AGREEMENT']) customerKind?: 'STANDARD' | 'AGREEMENT';
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ContactDto {
  @IsString() @Length(1, 150) name!: string;
  @IsOptional() @IsString() @MaxLength(80) role?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class ServiceDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(80) serviceType?: string;
  @IsOptional() @IsString() @MaxLength(80) technology?: string;
  @IsOptional() @IsString() @MaxLength(40) capacity?: string;
  @IsOptional() @IsString() @MaxLength(20) capacityUnit?: string;
  @IsOptional() @IsString() @MaxLength(80) planName?: string;
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsIn(['MONTHLY', 'WEEKLY', 'YEARLY', 'ONE_TIME', '']) billingPeriod?: string;
  @IsOptional() @IsString() @MaxLength(120) nodeName?: string;
  @IsOptional() @IsUUID() nodeId?: string;
  @IsOptional() @IsString() @MaxLength(80) distributionBox?: string;
  @IsOptional() @IsString() @MaxLength(120) agreement?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) currency?: string;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(',', '.') : value)
  @IsString() @MaxLength(16) installationPrice?: string;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(',', '.') : value)
  @IsString() @MaxLength(16) rentPrice?: string;
  @IsOptional() @IsString() @MaxLength(40) contractDocumentType?: string;
  @IsOptional() @IsString() @MaxLength(60) contractNumber?: string;
  @IsOptional() @IsString() @MaxLength(10) contractDate?: string;
  @IsOptional() @IsString() @MaxLength(60) serviceOrderReference?: string;
  @IsOptional() @IsString() @MaxLength(10) serviceOrderDate?: string;
  @IsOptional() @IsString() @MaxLength(10) validFrom?: string;
  @IsOptional() @IsString() @MaxLength(10) validUntil?: string;
  @IsOptional() @IsString() @MaxLength(10) activatedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) deactivatedOn?: string;
  @IsOptional() @IsString() @MaxLength(40) recordedStatus?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(3650) installationBusinessDays?: number;
  @IsOptional() @IsString() @MaxLength(40) equipmentDeliveryMode?: string;
  @IsOptional() @IsString() @MaxLength(1000) equipmentDescription?: string;
  @IsOptional() @IsString() @MaxLength(45) equipmentIp?: string;
  @IsOptional() @IsString() @MaxLength(200) equipmentPassword?: string;
  @IsOptional() @IsString() @MaxLength(150) technicianName?: string;
  @IsOptional() @IsUUID() technicianEmployeeId?: string;
  @IsOptional() @IsBoolean() iptvEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(500) iptvNote?: string;
  @IsOptional() @IsString() @MaxLength(40) equipmentPickupStatus?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(3650) validityAmount?: number;
  @IsOptional() @IsIn(['MONTHS', 'DAYS', '']) validityUnit?: string;
  @IsOptional() @IsBoolean() validUntilManual?: boolean;
  @IsOptional() @IsBoolean() openEndedValidity?: boolean;
  @IsOptional() @IsBoolean() requiresEquipment?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ServiceEquipmentDto)
  equipmentAssignments?: ServiceEquipmentDto[];
  @IsOptional() @IsString() @MaxLength(60) remittanceReference?: string;
  @IsOptional() @IsString() @MaxLength(60) recordReference?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
  @IsOptional() @IsIn(['CATALOG', 'CUSTOM']) catalogOrigin?: 'CATALOG' | 'CUSTOM';
  @IsOptional() @IsString() @MaxLength(2000) customDescription?: string;
  @IsOptional() @IsIn(['AUTOMATIC', 'CUSTOM']) billingDateMode?: 'AUTOMATIC' | 'CUSTOM';
  @IsOptional() @IsString() @MaxLength(10) billingDate?: string;
}

export class ServiceEquipmentDto {
  @IsUUID() productId!: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
}

export class CreateCustomerDto extends CustomerDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ServiceDto)
  services?: ServiceDto[];
}

export class SupplierDto {
  @IsUUID() companyId!: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsString() @Length(1, 200) legalName!: string;
  @IsOptional() @IsString() @MaxLength(200) tradeName?: string;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value)) @IsString() @Matches(/^\d{11}$/, { message: 'El RUC debe tener exactamente 11 dígitos.' }) taxId?: string;
  @IsOptional() @IsString() @MaxLength(40) personType?: string;
  @IsOptional() @IsString() @MaxLength(2) countryCode?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsString() @MaxLength(150) contactName?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE', 'EVALUATION', 'BLOCKED']) status?: 'ACTIVE' | 'INACTIVE' | 'EVALUATION' | 'BLOCKED';
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() @MaxLength(40) billingFrequency?: string;
  @IsOptional() @Transform(({ value }) => (value === '' || value === null || value === undefined ? undefined : Number(value))) @IsInt() @Min(1) @Max(31) dueDay?: number | null;
  @IsOptional() @IsEmail() @MaxLength(254) invoiceEmail?: string;
  @IsOptional() @IsString() @MaxLength(120) paymentReference?: string;
  @IsOptional() @IsString() @MaxLength(2000) supportHours?: string;
  @IsOptional() @IsString() @MaxLength(4000) supportProcedure?: string;
}

export class SupplierServiceDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) currency?: string;
  @IsOptional() @IsString() @MaxLength(16) amount?: string;
  @IsOptional() @IsString() @MaxLength(10) startedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) endedOn?: string;
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(80) serviceType?: string;
  @IsOptional() @IsString() @MaxLength(80) capacity?: string;
  @IsOptional() @IsString() @MaxLength(60) contractNumber?: string;
  @IsOptional() @IsString() @MaxLength(10) contractDate?: string;
  @IsOptional() @IsString() @MaxLength(16) installationAmount?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) installationCurrency?: string;
  @IsOptional() @IsString() @MaxLength(200) clientLabel?: string;
  @IsOptional() @IsString() @MaxLength(500) serviceAddress?: string;
  @IsOptional() @IsString() @MaxLength(80) assignedCidr?: string;
  @IsOptional() @IsString() @MaxLength(80) lanAddress?: string;
  @IsOptional() @IsString() @MaxLength(80) gateway?: string;
  @IsOptional() @IsString() @MaxLength(80) dnsPrimary?: string;
  @IsOptional() @IsString() @MaxLength(80) dnsSecondary?: string;
  @IsOptional() @IsString() @MaxLength(120) addressPool?: string;
  @IsOptional() @IsString() @MaxLength(20) vlan?: string;
  @IsOptional() @IsString() @MaxLength(80) subnetMask?: string;
  @IsOptional() @IsString() @MaxLength(80) circuitId?: string;
  @IsOptional() @IsString() @MaxLength(80) additionalIdentifier?: string;
  @IsOptional() @IsString() @MaxLength(40) billingFrequency?: string;
  @IsOptional() @IsString() @MaxLength(80) serviceIdentifier?: string;
  @IsOptional() @IsString() @MaxLength(2000) technicalNotes?: string;
}

export class DocumentLookupDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(8, 11)
  @Matches(/^\d+$/, { message: 'El número de documento solo admite dígitos.' })
  number!: string;
}

export class SupplierContactDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10) level?: number;
  @IsString() @Length(1, 150) name!: string;
  @IsOptional() @IsString() @MaxLength(80) role?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(40) channel?: string;
  @IsOptional() @IsString() @MaxLength(120) schedule?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class BankAccountDto {
  @IsString() @Length(1, 120) bankName!: string;
  @IsIn(['PEN', 'USD']) currency!: 'PEN' | 'USD';
  @IsString() @Length(1, 40) accountType!: string;
  @IsString() @Length(6, 30) accountNumber!: string;
  @IsOptional() @IsString() @MaxLength(20) cci?: string;
  @IsString() @Length(1, 200) holderName!: string;
  @IsOptional() @IsString() @MaxLength(120) paymentReference?: string;
  @IsOptional() @IsString() @MaxLength(40) swift?: string;
  @IsOptional() @IsString() @MaxLength(2000) paymentInstructions?: string;
}

export class SupplierRegisterDto extends SupplierDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => SupplierServiceDto)
  services?: SupplierServiceDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => SupplierContactDto)
  contacts?: SupplierContactDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => BankAccountDto)
  bankAccounts?: BankAccountDto[];
}

export class CustomerExportDto {
  @IsIn(['xlsx', 'docx', 'pdf'])
  format!: 'xlsx' | 'docx' | 'pdf';

  @IsIn(['all', 'domestic', 'corporate'])
  clientType!: 'all' | 'domestic' | 'corporate';

  @IsIn(['all', 'active', 'inactive', 'suspended'])
  status!: 'all' | 'active' | 'inactive' | 'suspended';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  columns!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsIn(['DOMESTIC', 'CORPORATE', ''])
  listCustomerType?: 'DOMESTIC' | 'CORPORATE' | '';

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED', ''])
  listStatus?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | '';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  ids?: string[];
}

export class CustomerEditServiceDto extends ServiceDto {
  @IsUUID()
  id!: string;
}

export class SaveCustomerEditDto extends CustomerDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CustomerEditServiceDto)
  updatedServices?: CustomerEditServiceDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ServiceDto)
  newServices?: ServiceDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  removedServiceIds?: string[];
}

export class CustomerBulkDto {
  @IsIn(['status'])
  action!: 'status';

  @IsUUID('4', { each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  ids!: string[];

  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CustomerNotifyDto {
  @IsUUID('4', { each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  ids!: string[];

  @IsString()
  @MaxLength(1000)
  message!: string;

  @IsUUID()
  whatsappSessionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  idempotencyKey?: string;
}

export class NodeRentalDto {
  @IsString() @Length(1, 160) nodeName!: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsIn(['PEN', 'USD', '']) currency?: string;
  @IsOptional() @IsString() @MaxLength(16) amount?: string;
  @IsOptional() @IsString() @MaxLength(10) startedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) endedOn?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

const DOCUMENT_TYPES = ['Factura', 'Recibo por honorarios', 'Boleta', 'Otro'] as const;
const PAYMENT_METHODS = ['Transferencia', 'Pago en ventanilla (banco)', 'Efectivo', 'Yape', 'Plin', 'Otro'] as const;

export class CompanyServiceRecordDto {
  @IsUUID() companyId!: string;
  @IsIn(['REGISTERED', 'EXTERNAL']) providerType!: 'REGISTERED' | 'EXTERNAL';
  @ValidateIf((value: CompanyServiceRecordDto) => value.providerType === 'REGISTERED')
  @IsUUID('4', { message: 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.' })
  supplierId?: string;
  @ValidateIf((value: CompanyServiceRecordDto) => value.providerType === 'EXTERNAL')
  @IsIn(['RUC', 'DNI'], { message: 'Selecciona una opción de la lista.' })
  externalDocumentType?: 'RUC' | 'DNI';
  @ValidateIf((value: CompanyServiceRecordDto) => value.providerType === 'EXTERNAL')
  @IsString()
  @Matches(/^\d+$/, { message: 'Ingresa únicamente números.' })
  externalDocumentNumber?: string;
  @IsOptional() @IsBoolean() externalConfirmed?: boolean;
  @IsIn([...DOCUMENT_TYPES]) documentType!: (typeof DOCUMENT_TYPES)[number];
  @IsOptional() @IsString() @MaxLength(80) documentNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) modelReference?: string;
  @IsString() @Length(1, 2000) serviceDescription!: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) issueDate?: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) dueDate?: string;
  @IsOptional() @IsString() @MaxLength(80) period?: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(',', '.') : value)
  @IsString() @MaxLength(16) @Matches(/^\d+(\.\d{1,2})?$/, { message: 'Ingresa un importe válido.' }) amount!: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) paymentDate?: string;
  @IsOptional() @IsIn(['', ...PAYMENT_METHODS]) paymentMethod?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
}

export class CompanyServiceRecordUpdateDto {
  @IsOptional() @IsIn([...DOCUMENT_TYPES]) documentType?: (typeof DOCUMENT_TYPES)[number];
  @IsOptional() @IsString() @MaxLength(80) documentNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) modelReference?: string;
  @IsOptional() @IsString() @Length(1, 2000) serviceDescription?: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) issueDate?: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) dueDate?: string;
  @IsOptional() @IsString() @MaxLength(80) period?: string;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(',', '.') : value)
  @IsString() @MaxLength(16) @Matches(/^\d+(\.\d{1,2})?$/, { message: 'Ingresa un importe válido.' }) amount?: string;
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^$|^\d{4}-\d{2}-\d{2}$/) paymentDate?: string;
  @IsOptional() @IsIn(['', ...PAYMENT_METHODS]) paymentMethod?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
}

export class CompanyServiceRecordLookupDto {
  @IsUUID() companyId!: string;
  @IsIn(['RUC', 'DNI']) documentType!: 'RUC' | 'DNI';
  @IsString() @Matches(/^\d+$/, { message: 'Ingresa únicamente números.' }) number!: string;
}

export class CompanyServiceExportDto {
  @IsIn(['xlsx', 'docx', 'pdf'])
  format!: 'xlsx' | 'docx' | 'pdf';

  @IsIn(['all', 'internet', 'telephony', 'dedicated', 'iptv', 'other'])
  serviceType!: 'all' | 'internet' | 'telephony' | 'dedicated' | 'iptv' | 'other';

  @IsIn(['all', 'active', 'pending', 'inactive', 'expired'])
  status!: 'all' | 'active' | 'pending' | 'inactive' | 'expired';

  @IsIn(['all', 'registered', 'external'])
  providerType!: 'all' | 'registered' | 'external';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(21)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  columns!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsIn(['PAID', 'PENDING', ''])
  listPaymentStatus?: 'PAID' | 'PENDING' | '';
}
