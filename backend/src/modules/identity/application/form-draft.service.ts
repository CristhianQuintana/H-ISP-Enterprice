import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/database/prisma.service';
import { AppError } from '../../../shared/errors/app-error';
import type { ActorContext } from '../domain/authorization';

const FORM_KEY = /^[a-z0-9-]{3,40}$/;
const MAX_PAYLOAD_CHARS = 80_000;

@Injectable()
export class FormDraftService {
  constructor(private readonly prisma: PrismaService) {}

  async read(actor: ActorContext, formKey: string) {
    this.assertKey(formKey);
    const row = await this.prisma.userFormDraft.findUnique({
      where: { userId_formKey: { userId: actor.userId, formKey } },
    });
    if (!row || row.status !== 'OPEN') return null;
    return present(row);
  }

  async save(actor: ActorContext, formKey: string, input: { step: number; payload: Prisma.InputJsonValue }) {
    this.assertKey(formKey);
    const encoded = JSON.stringify(input.payload ?? {});
    if (encoded.length > MAX_PAYLOAD_CHARS) {
      throw new AppError('INVALID_DRAFT', 'El borrador es demasiado grande para guardarse.', 400);
    }
    const step = Number.isInteger(input.step) ? Math.max(0, Math.min(10, input.step)) : 0;
    const row = await this.prisma.userFormDraft.upsert({
      where: { userId_formKey: { userId: actor.userId, formKey } },
      create: { userId: actor.userId, formKey, step, payload: input.payload, status: 'OPEN' },
      update: { step, payload: input.payload, status: 'OPEN' },
    });
    return present(row);
  }

  async clear(actor: ActorContext, formKey: string) {
    this.assertKey(formKey);
    await this.prisma.userFormDraft.deleteMany({ where: { userId: actor.userId, formKey } });
    return { status: 'cleared' as const };
  }

  private assertKey(formKey: string) {
    if (!FORM_KEY.test(formKey)) throw new AppError('INVALID_DRAFT', 'La clave del borrador no es válida.', 400);
  }
}

function present(row: { formKey: string; step: number; payload: Prisma.JsonValue; status: string; updatedAt: Date }) {
  return {
    formKey: row.formKey,
    step: row.step,
    payload: row.payload,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}
