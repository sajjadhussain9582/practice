import { describe, expect, it } from 'vitest';
import { renderTemplate } from '../templates';

const CREDS_PAYLOAD = {
  employeeName: 'Alice Smith',
  email: 'alice@example.com',
  tempPassword: 'Temp1234!',
  loginUrl: 'https://app.teamops.com/login',
};

describe('renderTemplate — employee-credentials', () => {
  const result = renderTemplate('employee-credentials', CREDS_PAYLOAD);

  it('returns a non-empty subject', () => {
    expect(result.subject.length).toBeGreaterThan(0);
  });

  it('subject contains no unresolved placeholders', () => {
    expect(result.subject).not.toMatch(/\{[^}]+\}/);
  });

  it('html contains the employee name', () => {
    expect(result.html).toContain(CREDS_PAYLOAD.employeeName);
  });

  it('html contains the email address', () => {
    expect(result.html).toContain(CREDS_PAYLOAD.email);
  });

  it('html contains the temporary password', () => {
    expect(result.html).toContain(CREDS_PAYLOAD.tempPassword);
  });

  it('html contains the login URL', () => {
    expect(result.html).toContain(CREDS_PAYLOAD.loginUrl);
  });

  it('text contains the employee name', () => {
    expect(result.text).toContain(CREDS_PAYLOAD.employeeName);
  });

  it('text contains the login URL', () => {
    expect(result.text).toContain(CREDS_PAYLOAD.loginUrl);
  });

  it('text contains no HTML tags', () => {
    expect(result.text).not.toMatch(/<[^>]+>/);
  });

  it('html and text are different representations', () => {
    expect(result.text).not.toBe(result.html);
  });
});
