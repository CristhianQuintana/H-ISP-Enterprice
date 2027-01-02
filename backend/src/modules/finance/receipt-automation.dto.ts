import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class SaveReceiptAutomationDto {
  @IsUUID() companyId!: string;
  @IsString() @Matches(/^\d{4}-\d{2}$/) period!: string;
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsString() @MinLength(1) @MaxLength(400) description!: string;
  @IsBoolean() isActive!: boolean;
  @IsBoolean() attachReceipt!: boolean;
  @IsIn(['PDF', 'PNG']) attachmentFormat!: string;
  @IsOptional() @IsUUID() whatsappSessionId?: string;
  @IsString() @MinLength(1) @MaxLength(4000) messageTemplate!: string;
  @IsBoolean() confirmed!: boolean;
}
