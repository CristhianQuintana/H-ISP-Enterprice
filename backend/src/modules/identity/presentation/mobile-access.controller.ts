import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../../../shared/errors/app-error';
import { ArrayUnique, IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MobileAccessService } from '../application/mobile-access.service';
import { normalizeIp, normalizeUserAgent } from '../infrastructure/identity.repository';
import { RequirePermission } from './access.decorator';
import type { AuthenticatedRequest } from './session.guard';

class GrantDto {
  @IsString()
  @MaxLength(80)
  permissionCode!: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;
}

class EnrollDto {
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

class UpsertMobileAccessDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  companyId!: string;

  @IsOptional()
  @IsIn(['PENDING_BINDING', 'LINKED', 'DISABLED', 'BLOCKED', 'PENDING', 'AUTHORIZED', 'SUSPENDED'])
  status?: 'PENDING_BINDING' | 'LINKED' | 'DISABLED' | 'BLOCKED' | 'PENDING' | 'AUTHORIZED' | 'SUSPENDED';

  @IsIn(['TECHNICIAN', 'ADMINISTRATOR'])
  appRole!: 'TECHNICIAN' | 'ADMINISTRATOR';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  referenceMac?: string | null;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions!: string[];

  @IsString()
  @MaxLength(128)
  password!: string;

  @IsString()
  @MaxLength(128)
  passwordConfirm!: string;
}

class PatchMobileAccessDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsIn(['PENDING_BINDING', 'LINKED', 'DISABLED', 'BLOCKED', 'PENDING', 'AUTHORIZED', 'SUSPENDED'])
  status?: 'PENDING_BINDING' | 'LINKED' | 'DISABLED' | 'BLOCKED' | 'PENDING' | 'AUTHORIZED' | 'SUSPENDED';

  @IsOptional()
  @IsIn(['TECHNICIAN', 'ADMINISTRATOR'])
  appRole?: 'TECHNICIAN' | 'ADMINISTRATOR';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  referenceMac?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  passwordConfirm?: string;
}

@Controller()
export class MobileAccessController {
  constructor(private readonly mobile: MobileAccessService) {}

  @Get('account/profile')
  profile(@Req() request: AuthenticatedRequest) {
    return this.mobile.profile(actor(request));
  }

  @Post('account/photo')
  async savePhoto(@Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_PHOTO', 'Seleccione una fotografía.', 400);
    const buffer = await file.toBuffer();
    return this.mobile.savePhoto(actor(request), { buffer, originalName: file.filename }, meta(request));
  }

  @Get('account/photo')
  async readPhoto(@Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.mobile.readPhoto(actor(request));
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Get('users/:userId/grants')
  @RequirePermission('users.view')
  grants(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.grants(actor(request), userId);
  }

  @Post('users/:userId/grants')
  grant(@Param('userId', ParseUUIDPipe) userId: string, @Body() body: GrantDto, @Req() request: AuthenticatedRequest) {
    return this.mobile.grant(actor(request), userId, body.permissionCode, body.companyId ?? null, meta(request));
  }

  @Delete('users/:userId/grants/:grantId')
  revoke(@Param('grantId', ParseUUIDPipe) grantId: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.revokeGrant(actor(request), grantId, meta(request));
  }

  @Get('mobile/accesses')
  @RequirePermission('users.mobile.view')
  listAccesses(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.mobile.listAccesses(actor(request), { q, companyId, status, page, pageSize });
  }

  @Get('mobile/accesses/employees')
  @RequirePermission('users.mobile.view')
  searchEmployees(
    @Req() request: AuthenticatedRequest,
    @Query('q') q = '',
    @Query('companyId') companyId?: string,
  ) {
    return this.mobile.searchEmployees(actor(request), q, companyId);
  }

  @Get('mobile/accesses/:id')
  @RequirePermission('users.mobile.view')
  getAccess(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.getAccess(actor(request), id);
  }

  @Post('mobile/accesses')
  @RequirePermission('users.mobile.manage')
  createAccess(@Body() body: UpsertMobileAccessDto, @Req() request: AuthenticatedRequest) {
    return this.mobile.createAccess(actor(request), body, meta(request));
  }

  @Patch('mobile/accesses/:id')
  @RequirePermission('users.mobile.manage')
  updateAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PatchMobileAccessDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.mobile.updateAccess(actor(request), id, body, meta(request));
  }

  @Post('mobile/accesses/:id/unlink')
  @RequirePermission('users.mobile.manage')
  unlink(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.unlinkDevice(actor(request), id, meta(request));
  }

  @Delete('mobile/accesses/:id')
  @RequirePermission('users.mobile.delete')
  deleteAccess(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.deleteAccess(actor(request), id, meta(request));
  }

  @Get('mobile/devices')
  @RequirePermission('users.mobile.view')
  devices(@Req() request: AuthenticatedRequest, @Query('userId') userId?: string) {
    return this.mobile.devices(actor(request), userId);
  }

  @Post('mobile/devices/enroll')
  enroll(@Body() body: EnrollDto, @Req() request: AuthenticatedRequest) {
    return this.mobile.enroll(actor(request), body, meta(request));
  }

  @Post('mobile/devices/:id/reset')
  @RequirePermission('mobile.devices.reset')
  reset(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.mobile.reset(actor(request), id, meta(request));
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}

function meta(request: AuthenticatedRequest) {
  return { ipAddress: normalizeIp(request.ip), userAgent: normalizeUserAgent(request.headers['user-agent']) };
}
