import nodemailer from "nodemailer";
import type { EmailMessage, EmailProvider, SendResult } from "../types";
import type { SmtpConfig } from "../config";

export class SmtpProvider implements EmailProvider {
  readonly name = "smtp";
  private readonly transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.port === 465,
      auth: { user: this.config.user, pass: this.config.pass },
    });
  }

  async send(message: EmailMessage): Promise<SendResult> {
    const recipients = (
      Array.isArray(message.to) ? message.to : [message.to]
    ).filter((recipient) => Boolean(recipient?.email?.trim()));

    if (recipients.length === 0) {
      return {
        success: false,
        provider: this.name,
        error: "No valid recipient email provided",
      };
    }

    const from = message.from ?? {
      email: this.config.from,
      name: this.config.fromName,
    };

    try {
      const info = await this.transporter.sendMail({
        from: from.name ? `"${from.name}" <${from.email}>` : from.email,
        to: recipients
          .map((recipient) =>
            recipient.name
              ? `"${recipient.name}" <${recipient.email}>`
              : recipient.email,
          )
          .join(", "),
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      return {
        success: true,
        provider: this.name,
        messageId: info.messageId,
      };
    } catch (err) {
      return {
        success: false,
        provider: this.name,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
