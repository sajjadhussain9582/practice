import { afterEach, describe, expect, it } from 'vitest';
import { resolveNotificationConfig } from '../config';

const SMTP_VARS = {
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '465',
  SMTP_USER: 'user@example.com',
  SMTP_PASS: 'secret',
  SMTP_FROM: 'noreply@example.com',
  SMTP_FROM_NAME: 'TestApp',
};

function setEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) process.env[k] = v;
}

function clearSmtpEnv() {
  for (const k of Object.keys(SMTP_VARS)) delete process.env[k];
}

afterEach(clearSmtpEnv);

describe('resolveNotificationConfig', () => {
  it('returns console provider when no SMTP vars are set', () => {
    clearSmtpEnv();
    expect(resolveNotificationConfig().provider).toBe('console');
  });

  it('console config has a sensible default from address', () => {
    clearSmtpEnv();
    const cfg = resolveNotificationConfig();
    expect(cfg.defaultFrom.email).toBeTruthy();
    expect(cfg.defaultFrom.name).toBeTruthy();
  });

  it('returns smtp provider when all required SMTP vars are set', () => {
    setEnv(SMTP_VARS);
    const cfg = resolveNotificationConfig();
    expect(cfg.provider).toBe('smtp');
  });

  it('smtp config carries host, user, from, and fromName', () => {
    setEnv(SMTP_VARS);
    const cfg = resolveNotificationConfig();
    if (cfg.provider !== 'smtp') throw new Error('expected smtp');
    expect(cfg.smtp.host).toBe('smtp.example.com');
    expect(cfg.smtp.user).toBe('user@example.com');
    expect(cfg.smtp.from).toBe('noreply@example.com');
    expect(cfg.smtp.fromName).toBe('TestApp');
  });

  it('parses SMTP_PORT correctly', () => {
    setEnv(SMTP_VARS);
    const cfg = resolveNotificationConfig();
    if (cfg.provider !== 'smtp') throw new Error('expected smtp');
    expect(cfg.smtp.port).toBe(465);
  });

  it('defaults SMTP port to 587 when SMTP_PORT is absent', () => {
    setEnv({ ...SMTP_VARS, SMTP_PORT: '' });
    delete process.env.SMTP_PORT;
    const cfg = resolveNotificationConfig();
    if (cfg.provider !== 'smtp') throw new Error('expected smtp');
    expect(cfg.smtp.port).toBe(587);
  });

  it('falls back to console when SMTP is only partially configured', () => {
    setEnv({ SMTP_HOST: 'smtp.example.com' }); // missing user/pass/from
    expect(resolveNotificationConfig().provider).toBe('console');
  });
});
