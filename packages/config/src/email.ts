export interface SendEmailParams {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
}

export interface SendEmailResult {
  provider: 'SENDGRID' | 'SENDGRID_TEST';
  messageId: string;
}

export interface SmtpTransportConfig {
  host: string;
  port: number;
  secure: boolean;
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
  auth?: { user: string; pass: string };
  tls?: { rejectUnauthorized: boolean };
}

export function isSendGridConfigured(): boolean {
  return Boolean(process.env.SENDGRID_API_KEY?.trim());
}

export function isSmtpConfigured(hostOverride?: string): boolean {
  return Boolean((hostOverride ?? process.env.SMTP_HOST)?.trim());
}

export function getDefaultFromEmail(): string {
  return (
    process.env.SENDGRID_FROM_EMAIL?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'noreply@logistics.local'
  );
}

/**
 * Builds a nodemailer-compatible SMTP transport configuration from environment
 * variables (with optional overrides from Nest ConfigService).
 */
export function getSmtpTransportConfig(overrides?: {
  host?: string;
  port?: string | number;
  secure?: string | boolean;
  user?: string;
  pass?: string;
  tlsRejectUnauthorized?: string | boolean;
}): SmtpTransportConfig | null {
  const host = (overrides?.host ?? process.env.SMTP_HOST)?.trim();
  if (!host) return null;

  const rawPort = overrides?.port ?? process.env.SMTP_PORT;
  const port =
    rawPort !== undefined && String(rawPort).trim() !== '' ? Number(rawPort) : 587;
  const rawSecure = overrides?.secure ?? process.env.SMTP_SECURE;
  const secure = rawSecure === true || rawSecure === 'true' || port === 465;

  const user = (overrides?.user ?? process.env.SMTP_USER)?.trim();
  const pass = (overrides?.pass ?? process.env.SMTP_PASS)?.trim();

  const rawRejectUnauthorized =
    overrides?.tlsRejectUnauthorized ?? process.env.SMTP_TLS_REJECT_UNAUTHORIZED;
  const rejectUnauthorized =
    rawRejectUnauthorized === false || rawRejectUnauthorized === 'false' ? false : true;

  return {
    host,
    port,
    secure,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    ...(user && pass ? { auth: { user, pass } } : {}),
    ...(!rejectUnauthorized ? { tls: { rejectUnauthorized: false } } : {}),
  };
}

export async function sendSendGridEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = process.env.SENDGRID_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('SENDGRID_API_KEY is not configured');
  }

  if (process.env.NODE_ENV === 'test') {
    return {
      provider: 'SENDGRID_TEST',
      messageId: `SG-TEST-${Date.now()}`,
    };
  }

  const fromEmail = params.from?.trim() || getDefaultFromEmail();
  const content: Array<{ type: string; value: string }> = [
    { type: 'text/plain', value: params.text },
  ];
  if (params.html) {
    content.push({ type: 'text/html', value: params.html });
  }

  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: params.to }] }],
      from: { email: fromEmail },
      subject: params.subject,
      content,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(
      `SendGrid email delivery failed (${response.status}): ${errorBody || response.statusText}`,
    );
  }

  const messageId = response.headers.get('x-message-id') || `SG-${Date.now()}`;
  return {
    provider: 'SENDGRID',
    messageId,
  };
}

