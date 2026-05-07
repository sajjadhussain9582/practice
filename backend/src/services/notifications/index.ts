import type {
  EmailMessage,
  EmailProvider,
  EmailRecipient,
  SendResult,
  TemplateId,
  TemplatePayloadMap,
} from './types';
import { ConsoleProvider } from './providers/consoleProvider';
import { SmtpProvider } from './providers/smtpProvider';
import { renderTemplate } from './templates';
import { resolveNotificationConfig } from './config';

function buildDefaultProvider(): EmailProvider {
  const config = resolveNotificationConfig();
  if (config.provider === 'smtp') {
    return new SmtpProvider(config.smtp);
  }
  return new ConsoleProvider();
}

/**
 * Creates an isolated notification service instance.
 * Pass a custom provider to override the default (useful in tests).
 */
export function createNotificationService(provider?: EmailProvider) {
  const p = provider ?? buildDefaultProvider();

  async function sendRaw(message: EmailMessage): Promise<SendResult> {
    try {
      const result = await p.send(message);
      if (result.success) {
        console.log(
          `[notifications] sent via ${result.provider} messageId=${result.messageId ?? 'n/a'}`,
        );
      } else {
        console.warn(
          `[notifications] send failed via ${result.provider}: ${result.error}`,
        );
      }
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error('[notifications] unexpected provider error:', err);
      return { success: false, provider: p.name, error };
    }
  }

  async function sendTemplate<T extends TemplateId>(
    templateId: T,
    payload: TemplatePayloadMap[T],
    recipients: EmailRecipient | EmailRecipient[],
  ): Promise<SendResult> {
    const config = resolveNotificationConfig();
    const rendered = renderTemplate(templateId, payload);
    return sendRaw({
      to: recipients,
      from: config.defaultFrom,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  return { sendRaw, sendTemplate, provider: p };
}

// ─── Lazy singleton for production use ───────────────────────────────────────
// Provider is selected on first call so env vars are read at usage time.

let _defaultService: ReturnType<typeof createNotificationService> | null = null;

function getDefaultService(): ReturnType<typeof createNotificationService> {
  if (!_defaultService) {
    _defaultService = createNotificationService();
    console.log(
      `[notifications] provider initialized: ${_defaultService.provider.name}`,
    );
  }
  return _defaultService;
}

export async function sendRaw(message: EmailMessage): Promise<SendResult> {
  return getDefaultService().sendRaw(message);
}

export async function sendTemplate<T extends TemplateId>(
  templateId: T,
  payload: TemplatePayloadMap[T],
  recipients: EmailRecipient | EmailRecipient[],
): Promise<SendResult> {
  return getDefaultService().sendTemplate(templateId, payload, recipients);
}

/** Reset the singleton — only for use in tests. */
export function _resetDefaultService(): void {
  _defaultService = null;
}
