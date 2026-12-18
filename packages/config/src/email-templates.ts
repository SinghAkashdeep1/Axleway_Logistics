function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface BrandedEmailOptions {
  brandName?: string;
  preheader?: string;
  badge?: string;
  title: string;
  greeting?: string;
  intro: string;
  otpCode?: string;
  otpLabel?: string;
  details?: Array<{ label: string; value: string }>;
  cta?: { label: string; url: string };
  note?: string;
  footerText?: string;
}

export function renderBrandedEmailHtml(opts: BrandedEmailOptions): string {
  const brandName = escapeHtml(opts.brandName?.trim() || 'Axleway');
  const preheader = opts.preheader ? escapeHtml(opts.preheader) : escapeHtml(opts.title);
  const badge = opts.badge ? escapeHtml(opts.badge) : '';
  const title = escapeHtml(opts.title);
  const greeting = opts.greeting ? escapeHtml(opts.greeting) : '';
  const intro = escapeHtml(opts.intro);
  const note = opts.note ? escapeHtml(opts.note) : '';
  const footerText = escapeHtml(
    opts.footerText || `This is an automated message from ${opts.brandName?.trim() || 'Axleway'}.`,
  );

  const detailsHtml =
    opts.details && opts.details.length > 0
      ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 20px 0; background-color: #FAF9F7; border: 1px solid #EAE7E1; border-radius: 12px;">
          <tr>
            <td style="padding: 14px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${opts.details
                  .map(
                    (d) => `
                  <tr>
                    <td style="padding: 4px 0; font-size: 13px; color: #6B7280; font-weight: 500;">${escapeHtml(d.label)}</td>
                    <td align="right" style="padding: 4px 0; font-size: 13px; color: #111827; font-weight: 600; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">${escapeHtml(d.value)}</td>
                  </tr>`,
                  )
                  .join('')}
              </table>
            </td>
          </tr>
        </table>`
      : '';

  const otpHtml = opts.otpCode
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
        <tr>
          <td align="center" style="background-color: #FAF9F7; border: 1px dashed #D6D1C7; border-radius: 14px; padding: 20px 16px;">
            ${
              opts.otpLabel
                ? `<div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #6B7280; margin-bottom: 10px;">${escapeHtml(opts.otpLabel)}</div>`
                : ''
            }
            <div style="font-size: 32px; font-weight: 800; letter-spacing: 0.22em; color: #111827; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; line-height: 1.2;">${escapeHtml(opts.otpCode)}</div>
          </td>
        </tr>
      </table>`
    : '';

  const ctaHtml = opts.cta
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 24px 0 8px;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(opts.cta.url)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #111827; color: #FFFFFF; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 26px; border-radius: 9999px;">
              ${escapeHtml(opts.cta.label)}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F5F3EE; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #111827;">
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F5F3EE; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #FFFFFF; border: 1px solid #EAE7E1; border-radius: 20px; overflow: hidden;">
          <tr>
            <td style="background-color: #111827; padding: 20px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display: inline-block; width: 10px; height: 10px; border-radius: 9999px; background-color: #E8501C; margin-right: 8px; vertical-align: middle;"></span>
                    <span style="font-size: 15px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.01em; vertical-align: middle;">${brandName}</span>
                  </td>
                  ${
                    badge
                      ? `<td align="right"><span style="display: inline-block; background-color: rgba(255,255,255,0.12); color: #F9FAFB; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 9999px;">${badge}</span></td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 28px 24px;">
              <h1 style="margin: 0 0 14px; font-size: 20px; font-weight: 700; color: #111827; line-height: 1.3;">${title}</h1>
              ${
                greeting
                  ? `<p style="margin: 0 0 12px; font-size: 14px; color: #374151; line-height: 1.6;">${greeting}</p>`
                  : ''
              }
              <p style="margin: 0; font-size: 14px; color: #4B5563; line-height: 1.6;">${intro}</p>
              ${detailsHtml}
              ${otpHtml}
              ${ctaHtml}
              ${
                note
                  ? `<p style="margin: 18px 0 0; font-size: 12px; color: #6B7280; line-height: 1.5;">${note}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background-color: #FAF9F7; border-top: 1px solid #EAE7E1; padding: 16px 28px;">
              <p style="margin: 0; font-size: 12px; color: #8A8F98; line-height: 1.5;">${footerText}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildInquiryOtpEmail(params: {
  brandName?: string;
  recipientName: string;
  referenceId: string;
  otp: string;
  expiresMinutes?: number;
}) {
  const brand = params.brandName?.trim() || 'Axleway';
  const expires = params.expiresMinutes ?? 10;
  const subject = `Your ${brand} Inquiry Verification OTP`;
  const text = `Hello ${params.recipientName},\n\nYour 4-digit OTP to view your inquiry status (${params.referenceId}) is: ${params.otp}\n\nThis code expires in ${expires} minutes.`;
  const html = renderBrandedEmailHtml({
    brandName: brand,
    badge: 'Verification Code',
    preheader: `Your verification code is ${params.otp}`,
    title: 'Verify Your Inquiry Status',
    greeting: `Hello ${params.recipientName},`,
    intro:
      'Use the one-time verification code below to securely view the latest status of your inquiry.',
    details: [{ label: 'Inquiry Reference', value: params.referenceId }],
    otpLabel: '4-Digit Verification OTP',
    otpCode: params.otp,
    note: `This code expires in ${expires} minutes. If you did not request this verification, you can safely ignore this email.`,
  });

  return { subject, text, html };
}

export function buildPasswordResetOtpEmail(params: {
  brandName?: string;
  employeeId: string;
  otp: string;
  expiresMinutes?: number;
}) {
  const brand = params.brandName?.trim() || 'Axleway';
  const expires = params.expiresMinutes ?? 2;
  const subject = 'Your password reset OTP';
  const text = `You requested a password reset for Employee ID ${params.employeeId}.\n\nYour 6-digit verification OTP is: ${params.otp}\n\nThis code expires in ${expires} minutes. If you did not request this, you can safely ignore this email.`;
  const html = renderBrandedEmailHtml({
    brandName: brand,
    badge: 'Password Reset',
    preheader: `Your password reset OTP is ${params.otp}`,
    title: 'Reset Your Password',
    intro:
      'We received a request to reset your account password. Enter the verification code below to continue.',
    details: [{ label: 'Employee ID', value: params.employeeId }],
    otpLabel: '6-Digit Verification OTP',
    otpCode: params.otp,
    note: `This code expires in ${expires} minutes. If you did not request a password reset, you can safely ignore this email.`,
  });

  return { subject, text, html };
}

export function buildUserInviteEmail(params: {
  brandName: string;
  employeeId: string;
  inviteUrl: string;
  expiresHours?: number;
}) {
  const expires = params.expiresHours ?? 72;
  const subject = `Set up your ${params.brandName} account`;
  const text = `You have been invited to ${params.brandName}.\n\nYour Employee ID for signing in is: ${params.employeeId}\n\nSet your password within ${expires} hours using this link:\n\n${params.inviteUrl}`;
  const html = renderBrandedEmailHtml({
    brandName: params.brandName,
    badge: 'Team Invitation',
    preheader: `You have been invited to join ${params.brandName}`,
    title: `Welcome to ${params.brandName}`,
    intro:
      'Your account has been created. Use the button below to set your password and complete your sign-in setup.',
    details: [{ label: 'Employee ID', value: params.employeeId }],
    cta: { label: 'Set Up Account', url: params.inviteUrl },
    note: `This invitation link expires in ${expires} hours. If the button does not work, copy and paste this URL into your browser: ${params.inviteUrl}`,
  });

  return { subject, text, html };
}

