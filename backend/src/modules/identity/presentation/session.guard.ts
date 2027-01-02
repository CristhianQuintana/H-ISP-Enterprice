import '@fastify/cookie';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppConfigService } from '../../../config/app-config.service';
import { hashSessionToken } from '../../../platform/security/session-token';
import { AppError } from '../../../shared/errors/app-error';
import { canAccessCompany, hasPermission, type ActorContext } from '../domain/authorization';
import { CSRF_COOKIE, CSRF_HEADER, SESSION_COOKIE } from '../domain/security-policy';
import { IdentityRepository } from '../infrastructure/identity.repository';
import { IS_PUBLIC, REQUIRED_PERMISSION } from './access.decorator';

export type AuthenticatedRequest = FastifyRequest & { actor?: ActorContext };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly repository: IdentityRepository,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies[SESSION_COOKIE];
    if (!token) {
      throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
    }

    const method = request.method.toUpperCase();
    const changesState = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
    if (changesState) {
      this.assertOrigin(request);
    }
    const csrf = readHeader(request, CSRF_HEADER);
    const actor = await this.repository.resolveSession(
      hashSessionToken(token),
      csrf,
      new Date(),
      changesState,
    );
    if (actor === 'inactive') {
      throw new AppError('ACCOUNT_INACTIVE', 'Su cuenta se encuentra inactiva.', 403);
    }
    if (actor === 'missing' || actor === 'expired') {
      throw new AppError('UNAUTHENTICATED', 'La sesión no es válida.', 401);
    }
    if (actor === 'csrf') {
      throw new AppError('CSRF_REJECTED', 'La solicitud no superó la verificación CSRF. Recargue la página e inicie sesión de nuevo.', 403);
    }

    const permission = this.reflector.getAllAndOverride<string | string[]>(REQUIRED_PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    const required = Array.isArray(permission) ? permission : permission ? [permission] : [];
    if (required.length > 0 && !required.some((code) => hasPermission(actor, code, actor.activeCompanyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta operación.', 403);
    }

    if (actor.scopedAccess) {
      assertScopedRequest(request, actor, required);
    }

    request.actor = actor;
    return true;
  }

  private assertOrigin(request: FastifyRequest): void {
    const allowed = this.config.values.corsOrigins;
    const origin = readHeader(request, 'origin') ?? originFromReferer(readHeader(request, 'referer'));
    if (!origin || !isAllowedOrigin(origin, allowed, this.config.values.nodeEnv)) {
      throw new AppError('CSRF_REJECTED', 'La solicitud no superó la verificación de origen.', 403);
    }
  }
}

const COMPANY_FIELDS = ['companyId', 'company_id', 'defaultCompanyId', 'activeCompanyId', 'companyIds'];

function assertScopedRequest(request: FastifyRequest, actor: ActorContext, required: readonly string[]): void {
  const path = (request.url ?? '').split('?')[0] ?? '';
  if (request.method.toUpperCase() === 'POST' && /\/companies\/?$/.test(path)) {
    throw new AppError('FORBIDDEN', 'Una cuenta limitada a empresas asignadas no puede crear empresas.', 403);
  }
  const sources: unknown[] = [request.params, request.query];
  // Los borradores son datos privados del propio usuario y no ejecutan operaciones.
  if (!/\/form-drafts\//.test(path)) sources.push(request.body);

  for (const source of sources) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    const record = source as Record<string, unknown>;
    for (const field of COMPANY_FIELDS) {
      const value = record[field];
      if (value === undefined || value === null || value === '') continue;
      const values = Array.isArray(value) ? value : [value];
      for (const item of values) {
        if (typeof item !== 'string') {
          throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
        }
        const companyId = item.toLowerCase();
        if (!canAccessCompany(actor, companyId)) {
          throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
        }
        if (required.length > 0 && !required.some((code) => hasPermission(actor, code, companyId))) {
          throw new AppError('FORBIDDEN', 'No tiene permiso para esta operación en la empresa solicitada.', 403);
        }
      }
    }
  }
}

function originFromReferer(referer?: string): string | undefined {
  if (!referer) return undefined;
  try {
    const url = new URL(referer);
    return `${url.protocol}//${url.host}`;
  } catch {
    return undefined;
  }
}

function isAllowedOrigin(origin: string, allowed: string[], nodeEnv: string): boolean {
  if (allowed.includes(origin)) return true;
  // En desarrollo, localhost y 127.0.0.1 con el mismo puerto son equivalentes.
  if (nodeEnv === 'production') return false;
  try {
    const incoming = new URL(origin);
    return allowed.some((entry) => {
      try {
        const configured = new URL(entry);
        if (incoming.port !== configured.port || incoming.protocol !== configured.protocol) return false;
        const localHosts = new Set(['localhost', '127.0.0.1']);
        return localHosts.has(incoming.hostname) && localHosts.has(configured.hostname);
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

function readHeader(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export { CSRF_COOKIE, SESSION_COOKIE };
