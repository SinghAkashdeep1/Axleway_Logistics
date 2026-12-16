import { Injectable } from '@nestjs/common';
import { NotificationChannel } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import * as nodemailer from 'nodemailer';
import {
  getDefaultFromEmail,
  getSmtpTransportConfig,
  isSendGridConfigured,
  sendSendGridEmail,
} from '@logistics/config';

export interface NotificationSendParams {
  recipient: string;
  subject?: string | null;
  body: string;
}

export interface NotificationSendResult {
  providerRef: string;
}

export interface NotificationProviderAdapter {
  readonly channel: NotificationChannel;
  send(params: NotificationSendParams): Promise<NotificationSendResult>;
}

@Injectable()
export class EmailNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.EMAIL;

  async send(params: NotificationSendParams): Promise<NotificationSendResult> {
    if (!params.recipient.includes('@')) {
      throw new Error(`Invalid email recipient: ${params.recipient}`);
    }
    if (isSendGridConfigured()) {
      const result = await sendSendGridEmail({
        to: params.recipient,
        subject: params.subject || 'Logistics Notification',
        text: params.body,
      });
      return { providerRef: result.messageId };
    }
    const smtpConfig = getSmtpTransportConfig();
    if (smtpConfig && process.env.NODE_ENV !== 'test') {
      const transporter = nodemailer.createTransport(smtpConfig);
      const info = await transporter.sendMail({
        from: getDefaultFromEmail(),
        to: params.recipient,
        subject: params.subject || 'Logistics Notification',
        text: params.body,
      });
      return {
        providerRef: (info.messageId || `SMTP-${randomUUID().slice(0, 10).toUpperCase()}`).slice(
          0,
          140,
        ),
      };
    }
    return { providerRef: `EMAIL-${randomUUID().slice(0, 10).toUpperCase()}` };
  }
}

@Injectable()
export class SmsNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.SMS;

  async send(params: NotificationSendParams): Promise<NotificationSendResult> {
    if (params.recipient.trim().length < 7) {
      throw new Error(`Invalid SMS recipient: ${params.recipient}`);
    }
    return { providerRef: `SMS-${randomUUID().slice(0, 10).toUpperCase()}` };
  }
}

@Injectable()
export class WhatsappNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.WHATSAPP;

  async send(params: NotificationSendParams): Promise<NotificationSendResult> {
    if (params.recipient.trim().length < 7) {
      throw new Error(`Invalid WhatsApp recipient: ${params.recipient}`);
    }
    return { providerRef: `WA-${randomUUID().slice(0, 10).toUpperCase()}` };
  }
}
