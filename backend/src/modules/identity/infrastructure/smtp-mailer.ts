import { Injectable } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../../config/app-config.service';

@Injectable()
export class SmtpMailer {
  private readonly transport: Transporter;

  constructor(private readonly config: AppConfigService) {
    const smtp = config.values.smtp;
    this.transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.password },
    });
  }

  async sendLoginCode(to: string, code: string, ttlSeconds: number): Promise<void> {
    const smtp = this.config.values.smtp;
    const minutes = Math.max(1, Math.ceil(ttlSeconds / 60));
    await this.transport.sendMail({
      from: { name: smtp.fromName, address: smtp.fromEmail },
      to,
      subject: 'Código de verificación H-ISP',
      text: [
        'Su código de verificación para ingresar a H-ISP es:',
        '',
        code,
        '',
        `Vence en ${minutes} minutos y solo puede usarse una vez.`,
        'Si usted no solicitó el acceso, ignore este mensaje.',
      ].join('\n'),
    });
  }

  async sendInvitation(to: string, firstName: string, activationUrl: string, expiresAt: Date): Promise<void> {
    const smtp = this.config.values.smtp;
    const expires = expiresAt.toLocaleString('es-PE', { timeZone: 'America/Lima' });
    await this.transport.sendMail({
      from: { name: smtp.fromName, address: smtp.fromEmail },
      to,
      subject: 'Active su cuenta de Corporación ISONET',
      text: [
        `Hola ${firstName},`,
        '',
        'Se creó su cuenta en Corporación ISONET.',
        'Para aceptarla, abra el siguiente enlace y defina su contraseña:',
        activationUrl,
        '',
        `El enlace vence el ${expires} y solo puede usarse una vez.`,
        'Este mensaje no contiene una contraseña.',
      ].join('\n'),
      html: [
        `<p>Hola ${escapeHtml(firstName)},</p>`,
        '<p>Se creó su cuenta en Corporación ISONET.</p>',
        `<p><a href="${escapeHtml(activationUrl)}">Aceptar invitación y activar cuenta</a></p>`,
        `<p>El enlace vence el ${escapeHtml(expires)} y solo puede usarse una vez. Este mensaje no contiene una contraseña.</p>`,
      ].join(''),
    });
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
