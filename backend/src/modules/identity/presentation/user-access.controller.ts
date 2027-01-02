import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AppError } from '../../../shared/errors/app-error';
import { UserAccessService } from '../application/user-access.service';
import { normalizeIp, normalizeUserAgent } from '../infrastructure/identity.repository';
import { RequirePermission } from './access.decorator';
import type { AuthenticatedRequest } from './session.guard';

class EditUserAccessDto {
  @IsUUID()
  roleId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  companyIds!: string[];

  @IsUUID()
  defaultCompanyId!: string;

  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  permissions!: string[];

  @IsOptional()
  @IsBoolean()
  applyRoleTemplate?: boolean;
}

export class EditUserDto {
  @IsString()
  @Length(64, 64)
  version!: string;

  @IsString()
  @Length(1, 100)
  firstName!: string;

  @IsString()
  @Length(1, 150)
  lastName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ValidateIf((_object: EditUserDto, value: unknown) => value !== null)
  @IsString()
  @MaxLength(30)
  phone!: string | null;

  @ValidateIf((object: EditUserDto) => object.access !== undefined)
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => EditUserAccessDto)
  access?: EditUserAccessDto;

  @IsOptional()
  @IsBoolean()
  acknowledgePending?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller('users')
export class UserAccessController {
  constructor(private readonly service: UserAccessService) {}

  @Get(':userId/profile')
  @RequirePermission('users.view')
  profile(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.service.profile(actor(request), userId);
  }

  @Get(':userId/edit')
  @RequirePermission('users.manage')
  edit(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.service.editOptions(actor(request), userId);
  }

  @Put(':userId/edit')
  @RequirePermission('users.manage')
  update(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: EditUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.update(actor(request), userId, body, {
      ipAddress: normalizeIp(request.ip),
      userAgent: normalizeUserAgent(request.headers['user-agent']),
    });
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}
