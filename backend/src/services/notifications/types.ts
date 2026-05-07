export type EmailRecipient = {
  email: string;
  name?: string;
};

export type EmailMessage = {
  to: EmailRecipient | EmailRecipient[];
  subject: string;
  html: string;
  text?: string;
  from?: EmailRecipient;
};

export type SendResult = {
  success: boolean;
  messageId?: string;
  provider: string;
  error?: string;
};

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<SendResult>;
}

export type TemplatePayloadMap = {
  'employee-credentials': {
    employeeName: string;
    email: string;
    tempPassword: string;
    loginUrl: string;
  };
};

export type TemplateId = keyof TemplatePayloadMap;
