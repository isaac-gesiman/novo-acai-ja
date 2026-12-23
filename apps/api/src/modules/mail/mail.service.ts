import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import nodemailer, { Transporter } from 'nodemailer';

interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  template: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  async sendPasswordReset(
    to: string,
    fullName: string,
    token: string,
    expiresInMinutes: number,
  ): Promise<void> {
    const appUrl = this.config.get<string>('APP_WEB_URL') ?? 'http://localhost:5173';
    const resetUrl = `${appUrl}/redefinir-senha?token=${encodeURIComponent(token)}`;
    const safeName = escapeHtml(fullName);
    await this.send({
      to,
      subject: 'Recuperação de senha — Novo Açaí Já',
      template: 'password_reset',
      text: [
        `Olá, ${fullName}.`,
        '',
        'Recebemos uma solicitação para redefinir a senha da sua conta no Novo Açaí Já.',
        `Acesse o link abaixo dentro de ${expiresInMinutes} minutos:`,
        resetUrl,
        '',
        'Se você não solicitou esta alteração, ignore este e-mail. Nenhuma alteração será feita.',
      ].join('\n'),
      html: [
        `<p>Olá, ${safeName}.</p>`,
        '<p>Recebemos uma solicitação para redefinir a senha da sua conta no Novo Açaí Já.</p>',
        `<p>Acesse o link abaixo dentro de ${expiresInMinutes} minutos:</p>`,
        `<p><a href="${escapeHtml(resetUrl)}">Redefinir senha</a></p>`,
        '<p>Se você não solicitou esta alteração, ignore este e-mail. Nenhuma alteração será feita.</p>',
      ].join(''),
    });
  }

  async sendEmailChangeVerification(
    to: string,
    fullName: string,
    token: string,
    expiresInMinutes: number,
  ): Promise<void> {
    const appUrl = this.config.get<string>('APP_WEB_URL') ?? 'http://localhost:5173';
    const confirmUrl = `${appUrl}/confirmar-email?token=${encodeURIComponent(token)}`;
    const safeName = escapeHtml(fullName);
    await this.send({
      to,
      subject: 'Confirmação de novo e-mail — Novo Açaí Já',
      template: 'email_change',
      text: [
        `Olá, ${fullName}.`,
        '',
        'Recebemos uma solicitação para alterar o e-mail da sua conta no Novo Açaí Já para este endereço.',
        `Confirme a alteração dentro de ${expiresInMinutes} minutos pelo link abaixo:`,
        confirmUrl,
        '',
        'Se você não solicitou esta alteração, ignore este e-mail. O e-mail atual continuará valendo.',
      ].join('\n'),
      html: [
        `<p>Olá, ${safeName}.</p>`,
        '<p>Recebemos uma solicitação para alterar o e-mail da sua conta no Novo Açaí Já para este endereço.</p>',
        `<p>Confirme a alteração dentro de ${expiresInMinutes} minutos pelo link abaixo:</p>`,
        `<p><a href="${escapeHtml(confirmUrl)}">Confirmar novo e-mail</a></p>`,
        '<p>Se você não solicitou esta alteração, ignore este e-mail. O e-mail atual continuará valendo.</p>',
      ].join(''),
    });
  }

  private async send(message: MailMessage): Promise<void> {
    const smtpHost = this.config.get<string>('SMTP_HOST')?.trim();
    const from = this.config.get<string>('MAIL_FROM') ?? 'Novo Açaí Já <nao-responda@localhost>';

    if (smtpHost) {
      if (!this.transporter) {
        const user = this.config.get<string>('SMTP_USER');
        const pass = this.config.get<string>('SMTP_PASS');
        this.transporter = nodemailer.createTransport({
          host: smtpHost,
          port: this.config.get<number>('SMTP_PORT') ?? 587,
          secure: this.config.get<boolean>('SMTP_SECURE') ?? false,
          auth: user ? { user, pass: pass ?? '' } : undefined,
        });
      }
      await this.transporter.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return;
    }

    const nodeEnv = this.config.get<string>('NODE_ENV') ?? 'development';
    if (nodeEnv === 'production') {
      throw new Error('Serviço de e-mail não configurado (SMTP_HOST ausente em produção).');
    }

    const configuredOutbox = this.config.get<string>('MAIL_OUTBOX_DIR')?.trim();
    const outboxDir = configuredOutbox || path.join(os.tmpdir(), 'novo-acai-ja-mail-outbox');

    await fs.promises.mkdir(outboxDir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(6).toString('hex')}.json`;
    const payload = {
      to: message.to,
      from,
      subject: message.subject,
      text: message.text,
      html: message.html,
      template: message.template,
      createdAt: new Date().toISOString(),
    };
    await fs.promises.writeFile(path.join(outboxDir, filename), JSON.stringify(payload, null, 2), 'utf8');
    if (nodeEnv !== 'test') {
      this.logger.log(`E-mail '${message.template}' gravado na caixa de saída de desenvolvimento (${filename}).`);
    }
  }
}
