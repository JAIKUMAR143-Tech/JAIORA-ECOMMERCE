export interface EmailLogEntry {
  id: string;
  to: string;
  subject: string;
  body: string;
  otpPreview?: string;
  mode: 'SMTP_CONFIGURED' | 'DEVELOPMENT_PREVIEW';
  sentAt: string;
}

const recentEmailLogs: EmailLogEntry[] = [];

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

export async function sendJaioraEmail(params: {
  to: string;
  subject: string;
  body: string;
  otpPreview?: string;
}): Promise<EmailLogEntry> {
  const mode = isSmtpConfigured() ? 'SMTP_CONFIGURED' : 'DEVELOPMENT_PREVIEW';
  const entry: EmailLogEntry = {
    id: `MAIL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    to: params.to,
    subject: `[JAIORA] ${params.subject}`,
    body: params.body,
    otpPreview: mode === 'DEVELOPMENT_PREVIEW' ? params.otpPreview : undefined,
    mode,
    sentAt: new Date().toISOString(),
  };

  recentEmailLogs.unshift(entry);
  if (recentEmailLogs.length > 50) {
    recentEmailLogs.pop();
  }

  console.log(
    `[JAIORA Email - ${mode}] To: ${entry.to} | Subject: ${entry.subject}${
      entry.otpPreview ? ` | Dev OTP: ${entry.otpPreview}` : ''
    }`
  );
  return entry;
}

export function getRecentEmailLogs(limit = 20): EmailLogEntry[] {
  return recentEmailLogs.slice(0, limit);
}
