import { describe, expect, it, vi } from 'vitest';
import type { EmailMessage, EmailProvider, SendResult } from '../types';
import { createNotificationService } from '../index';

function makeMockProvider(overrides: Partial<SendResult> = {}): EmailProvider {
  return {
    name: 'mock',
    send: vi.fn().mockResolvedValue({
      success: true,
      provider: 'mock',
      messageId: 'mock-001',
      ...overrides,
    } satisfies SendResult),
  };
}

function baseMessage(): EmailMessage {
  return {
    to: { email: 'test@example.com', name: 'Test User' },
    subject: 'Hello',
    html: '<p>Hello</p>',
    text: 'Hello',
  };
}

describe('createNotificationService', () => {
  it('returns sendRaw and sendTemplate functions', () => {
    const svc = createNotificationService(makeMockProvider());
    expect(typeof svc.sendRaw).toBe('function');
    expect(typeof svc.sendTemplate).toBe('function');
  });

  it('exposes the underlying provider', () => {
    const provider = makeMockProvider();
    const svc = createNotificationService(provider);
    expect(svc.provider).toBe(provider);
  });
});

describe('sendRaw', () => {
  it('delegates the message to the provider and returns its result', async () => {
    const provider = makeMockProvider();
    const { sendRaw } = createNotificationService(provider);
    const msg = baseMessage();

    const result = await sendRaw(msg);

    expect(result.success).toBe(true);
    expect(result.provider).toBe('mock');
    expect(provider.send).toHaveBeenCalledOnce();
    expect(provider.send).toHaveBeenCalledWith(msg);
  });

  it('catches provider exceptions and returns success=false with the error message', async () => {
    const provider: EmailProvider = {
      name: 'broken',
      send: vi.fn().mockRejectedValue(new Error('connection refused')),
    };
    const { sendRaw } = createNotificationService(provider);

    const result = await sendRaw(baseMessage());

    expect(result.success).toBe(false);
    expect(result.provider).toBe('broken');
    expect(result.error).toContain('connection refused');
  });

  it('passes through a failure result from the provider unchanged', async () => {
    const provider = makeMockProvider({ success: false, error: 'quota exceeded' });
    const { sendRaw } = createNotificationService(provider);

    const result = await sendRaw(baseMessage());

    expect(result.success).toBe(false);
    expect(result.error).toBe('quota exceeded');
  });
});

describe('sendTemplate', () => {
  it('renders template and forwards the result to the provider', async () => {
    const provider = makeMockProvider();
    const { sendTemplate } = createNotificationService(provider);

    await sendTemplate(
      'employee-credentials',
      {
        employeeName: 'Bob',
        email: 'bob@example.com',
        tempPassword: 'Temp99!',
        loginUrl: 'https://app.teamops.com/login',
      },
      { email: 'bob@example.com', name: 'Bob' },
    );

    expect(provider.send).toHaveBeenCalledOnce();

    const [sent] = (provider.send as ReturnType<typeof vi.fn>).mock
      .calls[0] as [EmailMessage];

    expect(sent.subject.length).toBeGreaterThan(0);
    expect(sent.html).toContain('Bob');
    expect(sent.to).toEqual({ email: 'bob@example.com', name: 'Bob' });
  });

  it('accepts an array of recipients', async () => {
    const provider = makeMockProvider();
    const { sendTemplate } = createNotificationService(provider);

    await sendTemplate(
      'employee-credentials',
      {
        employeeName: 'Carol',
        email: 'carol@example.com',
        tempPassword: 'TempAbc!',
        loginUrl: 'https://app.teamops.com/login',
      },
      [{ email: 'carol@example.com' }, { email: 'hr@example.com', name: 'HR Team' }],
    );

    const [sent] = (provider.send as ReturnType<typeof vi.fn>).mock
      .calls[0] as [EmailMessage];
    expect(Array.isArray(sent.to)).toBe(true);
  });

  it('returns the provider result', async () => {
    const provider = makeMockProvider();
    const { sendTemplate } = createNotificationService(provider);

    const result = await sendTemplate(
      'employee-credentials',
      {
        employeeName: 'Dave',
        email: 'dave@example.com',
        tempPassword: 'TempXyz!',
        loginUrl: 'https://app.teamops.com/login',
      },
      { email: 'dave@example.com' },
    );

    expect(result.success).toBe(true);
    expect(result.provider).toBe('mock');
  });
});
