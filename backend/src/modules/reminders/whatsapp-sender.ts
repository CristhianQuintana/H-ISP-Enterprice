import { Injectable } from '@nestjs/common';

export interface WhatsAppSendInput {
  sessionId: string;
  sessionName: string;
  toPhone: string;
  body: string;
  idempotencyKey: string;
}

export interface WhatsAppSendResult {
  ok: boolean;
  retryable: boolean;
  providerResponse?: string;
  errorMessage?: string;
}

/**
 * Puerto de envío. Baileys permanece en backend; esta implementación no almacena
 * credenciales y deja la ejecución registrada cuando el cliente aún no está vinculado.
 */
@Injectable()
export class WhatsAppSender {
  async send(input: WhatsAppSendInput): Promise<WhatsAppSendResult> {
    void input;
    return {
      ok: false,
      retryable: true,
      errorMessage: 'La sesión de WhatsApp está registrada, pero el cliente Baileys aún no está vinculado para envío.',
    };
  }
}
