import type { EmailMessage, EmailProvider, SendResult } from '../types';

export class ConsoleProvider implements EmailProvider {
  readonly name = 'console';

  async send(message: EmailMessage): Promise<SendResult> {
    const recipients = Array.isArray(message.to) ? message.to : [message.to];
    const toDisplay = recipients
      .map(r => (r.name ? `${r.name} <${r.email}>` : r.email))
      .join(', ');

    console.log('[notifications:console] ─────────────────────────────────');
    console.log(`  To:      ${toDisplay}`);
    console.log(`  Subject: ${message.subject}`);
    console.log(`  ─ ─ ─`);
    console.log(message.text ?? message.html);
    console.log('[notifications:console] ─────────────────────────────────');

    return {
      success: true,
      provider: this.name,
      messageId: `console-${Date.now()}`,
    };
  }
}
