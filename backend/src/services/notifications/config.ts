import type { EmailRecipient } from './types';

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  fromName: string;
};

export type NotificationConfig =
  | { provider: 'console'; defaultFrom: EmailRecipient }
  | { provider: 'smtp'; smtp: SmtpConfig; defaultFrom: EmailRecipient };

export function resolveNotificationConfig(): NotificationConfig {
  const host = process.env.SMTP_HOST?.trim();
  const rawPort = process.env.SMTP_PORT?.trim();
  const port = rawPort ? parseInt(rawPort, 10) : NaN;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const fromName = process.env.SMTP_FROM_NAME?.trim() ?? 'TeamOps';

  if (host && user && pass && from) {
    return {
      provider: 'smtp',
      smtp: {
        host,
        port: !isNaN(port) ? port : 587,
        user,
        pass,
        from,
        fromName,
      },
      defaultFrom: { email: from, name: fromName },
    };
  }

  return {
    provider: 'console',
    defaultFrom: { email: 'noreply@teamops.local', name: 'TeamOps' },
  };
}
