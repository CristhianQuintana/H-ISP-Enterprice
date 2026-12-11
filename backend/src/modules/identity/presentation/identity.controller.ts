import '@fastify/cookie';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { AppConfigService } from '../../../config/app-config.service';
import { AppError } from '../../../shared/errors/app-error';
import { IdentityService } from '../application/identity.service';
import { CSRF_COOKIE, SESSION_COOKIE } from '../domain/security-policy';
import { normalizeIp, normalizeUserAgent, type RequestMeta } from '../infrastructure/identity.repository';
import { Public, RequirePermission } from './access.decorator';
import {
  AcceptInvitationDto,
  AssignAccessDto,
  CreateCompanyDto,
  CreateUserDto,
  LoginDto,
  ResendCodeDto,
  ResetPasswordDto,
  UpdateSessionPolicyDto,
  SelectCompanyDto,
  UpdateCompanyDto,
  UpdateUserDto,
  VerifyLoginDto,
} from './identity.dto';
import type { AuthenticatedRequest } from './session.guard';

@Controller()
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @Post('auth/invitations/accept')
  acceptInvitation(@Body() body: AcceptInvitationDto, @Req() request: AuthenticatedRequest) {
    return this.identity.acceptInvitation(body.token, body.password, meta(request));
  }

  @Public()
  @Post('auth/login')
  login(@Body() body: LoginDto, @Req() request: AuthenticatedRequest) {
    return this.identity.login(body.email, body.password, meta(request));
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
    const result = await this.identity.verify(body.challengeId, body.code, meta(request));
    this.writeSessionCookies(reply, result.sessionToken, result.csrfToken);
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

  @Post('auth/company')
  selectCompany(
    @Body() body: SelectCompanyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.identity.selectCompany(actor(request), body.companyId, meta(request));
  }

  @Get('companies')
  @RequirePermission('companies.view')
  companies(@Req() request: AuthenticatedRequest) {
    return this.identity.listCompanies(actor(request));
  }

  @Get('companies/:companyId')
  @RequirePermission('companies.view')
  company(@Param('companyId', ParseUUIDPipe) companyId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.getCompany(actor(request), companyId);
  }

  @Post('companies')
  @RequirePermission('companies.manage')
  createCompany(@Body() body: CreateCompanyDto, @Req() request: AuthenticatedRequest) {
    return this.identity.createCompany(actor(request), body, meta(request));
  }

  @Delete('companies/:companyId')
  @RequirePermission('companies.manage')
  deleteCompany(@Param('companyId', ParseUUIDPipe) companyId: string, @Req() request: AuthenticatedRequest) {
    return this.identity.deleteCompany(actor(request), companyId, meta(request));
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
  users(@Req() request: AuthenticatedRequest) {
    return this.identity.listUsers(actor(request));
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
    return this.identity.resetPassword(actor(request), userId, body.password, meta(request));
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
  audit(@Req() request: AuthenticatedRequest, @Query('category') category?: string) {
    return this.identity.listAudit(actor(request), category);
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
    return this.identity.updateSessionPolicy(actor(request), body.minutes, meta(request));
  }

  @Get('dashboard/summary')
  @RequirePermission('dashboard.view')
  dashboard(@Req() request: AuthenticatedRequest) {
    return this.identity.dashboard(actor(request));
  }

  @Get('customers')
  @RequirePermission('customers.view')
  customers() {
    return {
      items: [],
      total: 0,
      notice:
        'El registro comercial de clientes se habilita cuando el modelo de datos de clientes quede validado.',
    };
  }

  private writeSessionCookies(reply: FastifyReply, sessionToken: string, csrfToken: string): void {
    const maxAge = Math.floor(this.config.values.session.absoluteTimeoutMs / 1000);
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
  };
}
