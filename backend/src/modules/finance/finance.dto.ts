import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class BoletaLineDto {
  @IsOptional() @IsUUID() conceptId?: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(240) description?: string;
  @IsOptional() @IsString() @MaxLength(40) unitCode?: string;
  @IsOptional() @IsString() @MaxLength(16) quantity?: string;
  @IsOptional() @IsString() @MaxLength(16) unitPrice?: string;
  @IsOptional() @IsIn(['GRAVADO', 'EXONERADO', 'INAFECTO']) taxAffectation?: string;
}

export class SaveIssuedBoletaDto {
  @IsUUID() companyId!: string;
  @IsUUID() customerId!: string;
  @IsOptional() @IsIn(['SALES_RECEIPT', 'COMMERCIAL_INVOICE']) documentType?: string;
  @IsOptional() @IsString() @MaxLength(20) series?: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsOptional() @IsString() @MaxLength(16) exchangeRate?: string;
  @IsOptional() @IsString() @MaxLength(10) exchangeRateDate?: string;
  @IsOptional() @IsIn(['DRAFT', 'PENDING_COMPLETE', 'PENDING_ATTACHMENT', 'COMPLETE', 'OBSERVED', 'ANNULLED']) internalStatus?: string;
  @IsOptional() @IsString() @MaxLength(500) statusReason?: string;
  @IsOptional() @IsString() @MaxLength(10) issuedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) dueOn?: string;
  @IsOptional() @IsString() @MaxLength(40) operationType?: string;
  @IsOptional() @IsIn(['CONTADO', 'CREDITO']) paymentForm?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
  @IsOptional() @IsString() @MaxLength(80) paymentTerm?: string;
  @IsOptional() @IsString() @MaxLength(120) paymentReference?: string;
  @IsOptional() @IsString() @MaxLength(20) partyDocumentType?: string;
  @IsOptional() @IsString() @MaxLength(30) partyDocumentNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) partyName?: string;
  @IsOptional() @IsString() @MaxLength(254) partyEmail?: string;
  @IsOptional() @IsString() @MaxLength(30) partyPhone?: string;
  @IsOptional() @IsString() @MaxLength(500) partyAddress?: string;
  @IsOptional() @IsString() @MaxLength(4000) observations?: string;
  @IsOptional() @IsBoolean() asDraft?: boolean;
  @IsOptional() @IsUUID() idempotencyKey?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BoletaLineDto)
  lines?: BoletaLineDto[];
}

export class SaveReceivedBoletaDto {
  @IsUUID() companyId!: string;
  @IsOptional() @IsUUID() supplierId?: string;
  @IsOptional() @IsString() @MaxLength(20) series?: string;
  @IsOptional() @IsString() @MaxLength(20) number?: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsOptional() @IsString() @MaxLength(10) receivedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) issuedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) dueOn?: string;
  @IsOptional() @IsString() @MaxLength(40) operationType?: string;
  @IsOptional() @IsIn(['CONTADO', 'CREDITO']) paymentForm?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
  @IsOptional() @IsString() @MaxLength(80) paymentTerm?: string;
  @IsOptional() @IsString() @MaxLength(120) paymentReference?: string;
  @IsOptional() @IsString() @MaxLength(20) partyDocumentType?: string;
  @IsOptional() @IsString() @MaxLength(30) partyDocumentNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) partyName?: string;
  @IsOptional() @IsString() @MaxLength(254) partyEmail?: string;
  @IsOptional() @IsString() @MaxLength(30) partyPhone?: string;
  @IsOptional() @IsString() @MaxLength(500) partyAddress?: string;
  @IsOptional() @IsString() @MaxLength(4000) observations?: string;
  @IsOptional() @IsBoolean() asDraft?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BoletaLineDto)
  lines?: BoletaLineDto[];
}

export class DocumentSeriesDto {
  @IsUUID() companyId!: string;
  @IsIn(['INTERNAL_RECEIPT', 'COMMERCIAL_INVOICE', 'ELECTRONIC_INVOICE', 'SALES_RECEIPT']) documentType!: string;
  @IsString() @Length(1, 20) series!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) nextNumber?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) padding?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class BillingConceptDto {
  @IsUUID() companyId!: string;
  @IsString() @Length(1, 40) code!: string;
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsIn(['RENT', 'INSTALLATION', 'EQUIPMENT', 'OTHER']) conceptKind!: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsString() @Length(1, 16) unitPrice!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class DocumentLineDto {
  @IsOptional() @IsUUID() conceptId?: string;
  @IsString() @Length(1, 40) code!: string;
  @IsString() @Length(1, 240) description!: string;
  @IsString() @Length(1, 16) quantity!: string;
  @IsString() @Length(1, 16) unitPrice!: string;
}

export class IssueDocumentDto {
  @IsUUID() companyId!: string;
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() serviceId?: string;
  @IsIn(['INTERNAL_RECEIPT', 'COMMERCIAL_INVOICE']) documentType!: string;
  @IsOptional() @IsString() @MaxLength(20) series?: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsOptional() @IsString() @MaxLength(40) periodLabel?: string;
  @IsOptional() @IsString() @MaxLength(10) issuedOn?: string;
  @IsOptional() @IsString() @MaxLength(10) dueOn?: string;
  @IsOptional() @IsString() @MaxLength(16) previousDebt?: string;
  @IsOptional() @IsString() @MaxLength(4000) observations?: string;
  @IsOptional() @IsString() @MaxLength(2000) deliveryNote?: string;
  @IsOptional() @IsUUID() idempotencyKey?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => DocumentLineDto)
  lines!: DocumentLineDto[];
}

export class DeliveryStatusDto {
  @IsIn(['PENDING', 'SENT', 'NOT_APPLICABLE']) deliveryStatus!: string;
  @IsOptional() @IsString() @MaxLength(10) deliveredOn?: string;
  @IsOptional() @IsString() @MaxLength(2000) deliveryNote?: string;
}

export class CollectionPaymentChargeDto {
  @IsString() @Length(1, 40) chargeType!: string;
  @IsString() @Length(1, 200) description!: string;
  @IsString() @Length(1, 16) amount!: string;
}

export class CollectionPaymentDto {
  @IsUUID() obligationId!: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsString() @MaxLength(40) paidOn!: string;
  @IsOptional() @IsString() @MaxLength(40) paidAt?: string;
  @IsOptional() @IsString() @Length(1, 16) amount?: string;
  @IsOptional() @IsString() @Length(1, 16) amountReceived?: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsIn(['CASH', 'TRANSFER', 'DEPOSIT', 'YAPE', 'PLIN', 'CARD', 'OTHER']) method!: string;
  @IsOptional() @IsUUID() receivingAccountId?: string;
  @IsOptional() @IsIn(['PAYMENT', 'DETRACTION', 'RENT_RECORD']) applicationKind?: string;
  @IsOptional() @IsString() @MaxLength(150) payerName?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
  @IsOptional() @IsString() @Length(1, 16) expectedBalance?: string;
  @IsOptional() @IsUUID() idempotencyKey?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CollectionPaymentChargeDto)
  additionalCharges?: CollectionPaymentChargeDto[];
}

export class CollectionPeriodDto {
  @IsUUID() companyId!: string;
  @IsString() @Length(7, 7) period!: string;
  @IsString() @MaxLength(10) dueOn!: string;
  @IsIn(['active', 'all']) scope!: string;
  @IsIn(['current', 'last']) tariff!: string;
  @IsIn(['exclude', 'include']) suspended!: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
}

export class CashHandoverDto {
  @IsUUID() companyId!: string;
  @IsString() @MaxLength(10) handedOverOn!: string;
  @IsIn(['PEN', 'USD']) currency!: string;
  @IsString() @Length(1, 16) amount!: string;
  @IsString() @Length(1, 150) handedByLabel!: string;
  @IsOptional() @IsString() @MaxLength(150) approvedByLabel?: string;
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status?: string;
  @IsOptional() @IsString() @MaxLength(2000) observations?: string;
}

export class IssuedStatusDto {
  @IsIn(['DRAFT', 'PENDING_COMPLETE', 'PENDING_ATTACHMENT', 'COMPLETE', 'OBSERVED', 'ANNULLED']) status!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
