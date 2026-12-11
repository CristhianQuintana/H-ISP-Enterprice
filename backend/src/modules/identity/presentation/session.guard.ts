import '@fastify/cookie';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppConfigService } from '../../../config/app-config.service';
import { hashSessionToken } from '../../../platform/security/session-token';
import { AppError } from '../../../shared/errors/app-error';
import { hasPermission, type ActorContext } from '../domain/authorization';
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
    if (actor === 'missing' || actor === 'expired') {
      throw new AppError('UNAUTHENTICATED', 'La sesión no es válida.', 401);
    }
    if (actor === 'csrf') {
      throw new AppError('CSRF_REJECTED', 'La solicitud no superó la verificación de origen.', 403);
    }

    const permission = this.reflector.getAllAndOverride<string>(REQUIRED_PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (permission && !hasPermission(actor, permission, actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta operación.', 403);
    }

    request.actor = actor;
    return true;
  }

  private assertOrigin(request: FastifyRequest): void {
    const origin = readHeader(request, 'origin');
    if (!origin || !this.config.values.corsOrigins.includes(origin)) {
      throw new AppError('CSRF_REJECTED', 'La solicitud no superó la verificación de origen.', 403);
    }
  }
}

function readHeader(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export { CSRF_COOKIE, SESSION_COOKIE };
