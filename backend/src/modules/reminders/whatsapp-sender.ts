import { Injectable } from '@nestjs/common';
import { WhatsAppRuntime } from '../integrations/whatsapp-runtime';

export interface WhatsAppSendInput {
  sessionId: string;
  sessionName: string;
  toPhone: string;
  body: string;
  idempotencyKey: string;
  image?: { mimeType: string; buffer: Buffer } | null;
}

export interface WhatsAppSendResult {
  ok: boolean;
  retryable: boolean;
  providerResponse?: string;
  errorMessage?: string;
}

@Injectable()
export class WhatsAppSender {
  constructor(private readonly whatsapp: WhatsAppRuntime) {}

  async send(input: WhatsAppSendInput): Promise<WhatsAppSendResult> {
    if (input.image) {
      return this.whatsapp.sendImage(input.sessionId, input.toPhone, input.body, input.image, input.idempotencyKey);
    }
    return this.whatsapp.sendText(input.sessionId, input.toPhone, input.body, input.idempotencyKey);
  }
}
