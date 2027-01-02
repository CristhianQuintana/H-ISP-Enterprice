import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { DniLookupDto, EmployeeBulkDto, EmployeeDto, RucLookupDto } from './employee.dto';
import { EmployeeService } from './employee.service';

@Controller('employees')
export class EmployeeController {
  constructor(private readonly employees: EmployeeService) {}

  @Get()
  @RequirePermission('staff.view', 'mobile.admin.staff.view', 'mobile.admin.staff.manage')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('areaId') areaId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.employees.list(actor(request), { companyId, q, status, areaId, page, pageSize });
  }

  @Post('bulk')
  @RequirePermission('employees.manage')
  bulk(@Body() body: EmployeeBulkDto, @Req() request: AuthenticatedRequest) {
    return this.employees.bulkStatus(actor(request), body.ids, body.employmentStatus, meta(request));
  }

  @Post('lookup/dni')
  @RequirePermission('employees.manage')
  lookupDni(@Body() body: DniLookupDto, @Req() request: AuthenticatedRequest) {
    return this.employees.lookupDni(actor(request), body.documentNumber, meta(request));
  }

  @Post('lookup/ruc')
  @RequirePermission('employees.manage')
  lookupRuc(@Body() body: RucLookupDto, @Req() request: AuthenticatedRequest) {
    return this.employees.lookupRuc(actor(request), body.taxId, meta(request));
  }

  @Get('areas')
  @RequirePermission('staff.view', 'mobile.admin.staff.view', 'mobile.admin.staff.manage')
  areas(@Query('companyId') companyId: string, @Req() request: AuthenticatedRequest) {
    return this.employees.listAreas(actor(request), companyId);
  }

  @Get(':id')
  @RequirePermission('staff.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.employees.get(actor(request), id);
  }

  @Post()
  @RequirePermission('employees.manage')
  create(@Body() body: EmployeeDto, @Req() request: AuthenticatedRequest) {
    return this.employees.create(actor(request), body, meta(request));
  }

  @Patch(':id')
  @RequirePermission('employees.manage')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: EmployeeDto, @Req() request: AuthenticatedRequest) {
    return this.employees.update(actor(request), id, body, meta(request));
  }

  @Delete(':id')
  @RequirePermission('employees.delete')
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.employees.deactivate(actor(request), id, meta(request));
  }

  @Post(':id/photo')
  @RequirePermission('employees.manage')
  async photo(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) {
      throw new AppError('INVALID_PHOTO', 'Seleccione una fotografía.', 400);
    }
    const buffer = await file.toBuffer();
    return this.employees.savePhoto(
      actor(request),
      id,
      { buffer, mimeType: file.mimetype, originalName: file.filename },
      meta(request),
    );
  }

  @Delete(':id/photo')
  @RequirePermission('employees.manage')
  removePhoto(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.employees.removePhoto(actor(request), id, meta(request));
  }

  @Get(':id/photo')
  @RequirePermission('staff.view')
  async readPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.employees.readPhoto(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Get(':id/files')
  @RequirePermission('staff.view')
  files(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.employees.listFiles(actor(request), id);
  }

  @Post(':id/files')
  @RequirePermission('employees.manage')
  async addFile(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) {
      throw new AppError('INVALID_FILE', 'Seleccione un archivo.', 400);
    }
    const buffer = await file.toBuffer();
    return this.employees.addFile(
      actor(request),
      id,
      { buffer, mimeType: file.mimetype, originalName: file.filename },
      meta(request),
    );
  }

  @Delete(':id/files/:fileId')
  @RequirePermission('employees.manage')
  removeFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employees.removeFile(actor(request), id, fileId, meta(request));
  }

  @Get(':id/files/:fileId')
  @RequirePermission('staff.view')
  async readFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.employees.readFile(actor(request), id, fileId);
    reply.header('Content-Type', file.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${file.originalName.replace(/"/g, '')}"`);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) {
    throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  }
  return request.actor;
}

function meta(request: AuthenticatedRequest) {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined),
  };
}
