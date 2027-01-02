import '@fastify/cookie';
import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppConfigService } from '../../../config/app-config.service';
import { AppError } from '../../../shared/errors/app-error';
import { ExecutiveDashboardService } from '../application/executive-dashboard.service';
import { FormDraftService } from '../application/form-draft.service';
import { IdentityService } from '../application/identity.service';
import { hasPermission } from '../domain/authorization';
import { CSRF_COOKIE, SESSION_COOKIE } from '../domain/security-policy';
import { normalizeIp, normalizeUserAgent, type RequestMeta } from '../infrastructure/identity.repository';
import { Public, RequirePermission } from './access.decorator';
import {
  AcceptInvitationDto,
  AssignAccessDto,
  BulkUsersDto,
  CompanyRucLookupDto,
  CompanyTaxCredentialDto,
  CreateCompanyDto,
  CreateUserDto,
  LoginDto,
  ResendCodeDto,
  ResetPasswordDto,
  UpdateSessionPolicyDto,
  UpdateGeneralSettingsDto,
  SelectCompanyDto,
  UpdateCompanyDto,
  UpdateUserDto,
  VerifyLoginDto,
  FormDraftDto,
} from './identity.dto';
import type { AuthenticatedRequest } from './session.guard';

@Controller()
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly executive: ExecutiveDashboardService,
    private readonly drafts: FormDraftService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @Post('auth/invitations/accept')
  acceptInvitation(@Body() body: AcceptInvitationDto, @Req() request: AuthenticatedRequest) {
    return this.identity.acceptInvitation(body.token, body.password, meta(request));
  }

  @Public()
  @Post('auth/login')
  async login(
    @Body() body: LoginDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.identity.login(body, meta(request));
    if (result.status === 'authenticated') {
      this.writeSessionCookies(reply, result.sessionToken, result.csrfToken, result.cookieMaxAgeSeconds);
      return result.session;
    }
    return result;
  }

  @Public()
  @Post('auth/verification/resend')
  resend(@Body() body: ResendCodeDto, @Req() request: AuthenticatedRequest) {
    return this.identity.resend(body.challengeId, meta(request));
  }

  @Public()
  @Post('auth/verification')
  async verify(
    @Body() body: VerifyLoginDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.identity.verify(body.challengeId, body.code, meta(request), body.device);
    this.writeSessionCookies(reply, result.sessionToken, result.csrfToken, result.cookieMaxAgeSeconds);
    return result.session;
  }

  @Post('auth/logout')
  async logout(@Req() request: AuthenticatedRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.identity.logout(request.cookies[SESSION_COOKIE], meta(request));
    this.clearSessionCookies(reply);
    return { status: 'signed_out' as const };
  }

  @Get('auth/session')
  session(@Req() request: AuthenticatedRequest) {
    return this.identity.session(actor(request));
  }

  @Get('form-drafts/:formKey')
  readDraft(@Param('formKey') formKey: string, @Req() request: AuthenticatedRequest) {
    return this.drafts.read(actor(request), formKey);
  }

  @Put('form-drafts/:formKey')
  saveDraft(@Param('formKey') formKey: string, @Body() body: FormDraftDto, @Req() request: AuthenticatedRequest) {
    return this.drafts.save(actor(request), formKey, { step: body.step, payload: (body.payload ?? {}) as never });
  }

  @Delete('form-drafts/:formKey')
  clearDraft(@Param('formKey') formKey: string, @Req() request: AuthenticatedRequest) {
    return this.drafts.clear(actor(request), formKey);
  }

  @Post('auth/company')
  selectCompany(
    @Body() body: SelectCompanyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.selectCompany(actor(request), body.companyId, meta(request));
  }

  @Get('companies')
  @RequirePermission('companies.view')
  companies(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    if (page === undefined) return this.identity.listCompanies(actor(request));
    return this.identity.companyDirectory(actor(request), { page: Number(page), pageSize: Number(pageSize), search, status });
  }

  @Get('companies/:companyId')
  @RequirePermission('companies.view')
  company(@Param('companyId', ParseUUIDPipe) companyId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.getCompany(actor(request), companyId);
  }

  @Post('companies/lookup/ruc')
  @RequirePermission('companies.manage')
  lookupCompanyRuc(@Body() body: CompanyRucLookupDto, @Req() request: AuthenticatedRequest) {
    return this.identity.lookupCompanyRuc(actor(request), body.taxId, meta(request));
  }

  @Post('companies')
  @RequirePermission('companies.manage')
  createCompany(@Body() body: CreateCompanyDto, @Req() request: AuthenticatedRequest) {
    return this.identity.createCompany(actor(request), body, meta(request));
  }

  @Delete('companies/:companyId')
  @RequirePermission('companies.delete')
  deleteCompany(@Param('companyId', ParseUUIDPipe) companyId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.deleteCompany(actor(request), companyId, meta(request));
  }

  @Post('companies/:companyId/logo')
  @RequirePermission('companies.manage')
  async companyLogo(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) {
      throw new AppError('INVALID_LOGO', 'Seleccione un logo.', 400);
    }
    return this.identity.saveLogo(actor(request), companyId, {
      buffer: await file.toBuffer(),
      mimeType: file.mimetype,
      originalName: file.filename,
    }, meta(request));
  }

  @Get('companies/:companyId/logo')
  @RequirePermission('companies.view')
  async readCompanyLogo(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.identity.readLogo(actor(request), companyId);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Delete('companies/:companyId/logo')
  @RequirePermission('companies.manage')
  removeCompanyLogo(@Param('companyId', ParseUUIDPipe) companyId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.removeLogo(actor(request), companyId);
  }

  @Post('companies/:companyId/certificate')
  @RequirePermission('companies.manage')
  async companyCertificate(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) {
      throw new AppError('INVALID_CERTIFICATE', 'Seleccione el certificado digital.', 400);
    }
    return this.identity.saveCertificate(actor(request), companyId, {
      buffer: await file.toBuffer(),
      originalName: file.filename,
    });
  }

  @Patch('companies/:companyId/tax-credentials')
  @RequirePermission('companies.manage')
  saveTaxCredentials(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() body: CompanyTaxCredentialDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.saveTaxSecrets(actor(request), companyId, body, meta(request));
  }

  @Patch('companies/:companyId')
  @RequirePermission('companies.manage')
  updateCompany(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() body: UpdateCompanyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.updateCompany(actor(request), companyId, body, meta(request));
  }

  @Get('users')
  @RequirePermission('users.view')
  users(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('search') search?: string,
    @Query('companyId') companyId?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ) {
    if (page === undefined) return this.identity.listUsers(actor(request));
    return this.identity.userDirectory(actor(request), { page: Number(page), pageSize: Number(pageSize), search, companyId, roleCode: role, status });
  }

  @Get('users/email-available')
  @RequirePermission('users.manage')
  emailAvailable(@Query('email') email = '') {
    return this.identity.emailAvailable(email);
  }

  @Get('users/registration-options')
  @RequirePermission('users.manage')
  registrationOptions(@Req() request: AuthenticatedRequest) {
    return this.identity.registrationOptions(actor(request));
  }

  @Get('users/:userId')
  @RequirePermission('users.view')
  user(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.getUser(actor(request), userId);
  }

  @Post('users/bulk')
  @RequirePermission('users.manage')
  bulkUsers(@Body() body: BulkUsersDto, @Req() request: AuthenticatedRequest) {
    return this.identity.bulkUsers(actor(request), body, meta(request));
  }

  @Post('users')
  @RequirePermission('users.manage')
  createUser(@Body() body: CreateUserDto, @Req() request: AuthenticatedRequest) {
    return this.identity.createUser(actor(request), body, meta(request));
  }

  @Patch('users/:userId')
  @RequirePermission('users.manage')
  updateUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.updateUser(actor(request), userId, body, meta(request));
  }

  @Delete('users/:userId')
  @RequirePermission('users.delete')
  deleteUser(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.deleteUser(actor(request), userId, meta(request));
  }

  @Post('users/:userId/access')
  @RequirePermission('users.manage')
  assignAccess(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: AssignAccessDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.assignRole(actor(request), userId, body.companyId, body.roleCode, meta(request))
      .then(() => this.identity.assignCompany(actor(request), userId, body.companyId, meta(request)));
  }

  @Post('users/:userId/invitation')
  @RequirePermission('users.manage')
  resendInvitation(@Param('userId', ParseUUIDPipe) userId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.resendInvitation(actor(request), userId, meta(request));
  }

  @Post('users/:userId/password')
  @RequirePermission('users.manage')
  resetPassword(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: ResetPasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.resetPassword(actor(request), userId, body.password, meta(request), body.confirmPassword);
  }

  @Post('users/role-assignments/:assignmentId/revoke')
  @RequirePermission('users.manage')
  revokeRole(
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.revokeRole(actor(request), assignmentId, meta(request));
  }

  @Get('access/roles')
  @RequirePermission('access.view')
  roles() {
    return this.identity.listRoles();
  }

  @Get('audit')
  @RequirePermission('audit.view')
  audit(
    @Req() request: AuthenticatedRequest,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('period') period?: string,
    @Query('eventType') eventType?: string,
    @Query('severity') severity?: string,
    @Query('companyId') companyId?: string,
    @Query('search') search?: string,
  ) {
    if (page === undefined) return this.identity.listAudit(actor(request), category);
    return this.identity.auditDirectory(actor(request), { page: Number(page), pageSize: 25, period, category, eventType, severity, companyId, search });
  }

  @Get('audit/export')
  @RequirePermission('audit.view')
  async exportAudit(
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
    @Query('category') category?: string,
    @Query('period') period?: string,
    @Query('eventType') eventType?: string,
    @Query('severity') severity?: string,
    @Query('companyId') companyId?: string,
    @Query('search') search?: string,
  ) {
    const file = await this.identity.exportAudit(actor(request), { period, category, eventType, severity, companyId, search }, meta(request));
    reply.header('Content-Type', file.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${file.fileName}"`);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Get('audit/:eventId')
  @RequirePermission('audit.view')
  auditEvent(@Param('eventId', ParseUUIDPipe) eventId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.auditEvent(actor(request), eventId);
  }

  @Get('staff')
  @RequirePermission('staff.view')
  staff(@Req() request: AuthenticatedRequest) {
    return this.identity.listUsers(actor(request));
  }

  @Get('settings/session')
  @RequirePermission('settings.view')
  sessionPolicy() {
    return this.identity.sessionPolicy();
  }

  @Patch('settings/session')
  @RequirePermission('settings.manage')
  updateSessionPolicy(@Body() body: UpdateSessionPolicyDto, @Req() request: AuthenticatedRequest) {
    return this.identity.updateSessionPolicy(actor(request), body, meta(request));
  }

  @Get('settings/general')
  @RequirePermission('settings.view')
  generalSettings(@Req() request: AuthenticatedRequest) {
    return this.identity.generalSettings(actor(request));
  }

  @Patch('settings/general')
  @RequirePermission('settings.view')
  updateGeneralSettings(@Body() body: UpdateGeneralSettingsDto, @Req() request: AuthenticatedRequest) {
    const current = actor(request);
    return this.identity.updateGeneralSettings(
      current,
      body,
      meta(request),
      hasPermission(current, 'settings.manage', current.activeCompanyId),
    );
  }

  @Get('dashboard/summary')
  @RequirePermission('dashboard.view')
  dashboard(@Req() request: AuthenticatedRequest) {
    return this.identity.dashboard(actor(request));
  }

  @Get('dashboard/executive')
  @RequirePermission('dashboard.view')
  executiveDashboard(
    @Req() request: AuthenticatedRequest,
    @Query('period') period?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('companyId') companyId?: string,
    @Query('customerType') customerType?: string,
    @Query('district') district?: string,
    @Query('serviceType') serviceType?: string,
  ) {
    return this.executive.load(actor(request), { period, from, to, companyId, customerType, district, serviceType });
  }

  private writeSessionCookies(
    reply: FastifyReply,
    sessionToken: string,
    csrfToken: string,
    cookieMaxAgeSeconds?: number,
  ): void {
    const maxAge = cookieMaxAgeSeconds
      ?? Math.floor(this.config.values.session.absoluteTimeoutMs / 1000);
    const base = {
      path: '/',
      sameSite: 'lax' as const,
      secure: this.config.values.nodeEnv === 'production',
      maxAge,
    };
    reply.setCookie(SESSION_COOKIE, sessionToken, { ...base, httpOnly: true });
    reply.setCookie(CSRF_COOKIE, csrfToken, { ...base, httpOnly: false });
  }

  private clearSessionCookies(reply: FastifyReply): void {
    const base = {
      path: '/',
      sameSite: 'lax' as const,
      secure: this.config.values.nodeEnv === 'production',
    };
    reply.clearCookie(SESSION_COOKIE, { ...base, httpOnly: true });
    reply.clearCookie(CSRF_COOKIE, { ...base, httpOnly: false });
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) {
    throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  }
  return request.actor;
}

function meta(request: AuthenticatedRequest): RequestMeta {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(request.headers['user-agent']),
    client: request.headers['x-hisp-client'] === 'mobile' ? 'mobile' : 'web',
  };
}
