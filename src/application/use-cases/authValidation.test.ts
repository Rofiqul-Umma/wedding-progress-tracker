import { describe, it, expect } from 'vitest';
import {
  normalizeEmail,
  validateChangePasswordInput,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateRegistrationInput,
} from './authValidation';

describe('authValidation', () => {
  it('normalizes email casing and whitespace', () => {
    expect(normalizeEmail('  Bride.User@Example.COM  ')).toBe('bride.user@example.com');
  });

  it('accepts international Unicode names and enforces length bounds', () => {
    expect(validateDisplayName('Siti Rahayu 🌸')).toBeNull();
    expect(validateDisplayName('José María-Özil')).toBeNull();
    expect(validateDisplayName('   ')).toBe('required');
    expect(validateDisplayName('A')).toBe('tooShort');
    expect(validateDisplayName('A'.repeat(65))).toBe('tooLong');
  });

  it('validates email presence and format', () => {
    expect(validateEmail('')).toBe('required');
    expect(validateEmail('not-an-email')).toBe('invalid');
    expect(validateEmail('user@localhost')).toBe('invalid');
    expect(validateEmail('partner@evermore.app')).toBeNull();
  });

  it('validates password bounds', () => {
    expect(validatePassword('')).toBe('required');
    expect(validatePassword('1234567')).toBe('tooShort');
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('a'.repeat(129))).toBe('tooLong');
  });

  it('validates registration payload as a whole', () => {
    expect(
      validateRegistrationInput({
        displayName: 'Amara Putri',
        email: 'amara@example.com',
        password: 'strong-password-1',
      }),
    ).toEqual({
      valid: true,
      errors: { displayName: null, email: null, password: null },
    });

    expect(
      validateRegistrationInput({
        displayName: 'A',
        email: 'bad',
        password: '123',
      }),
    ).toEqual({
      valid: false,
      errors: { displayName: 'tooShort', email: 'invalid', password: 'tooShort' },
    });
  });

  it('rejects unchanged password during change-password flow', () => {
    expect(
      validateChangePasswordInput({
        currentPassword: 'old-password',
        newPassword: 'old-password',
      }),
    ).toEqual({
      valid: false,
      errors: { currentPassword: null, newPassword: 'samePassword' },
    });

    expect(
      validateChangePasswordInput({
        currentPassword: 'old-password',
        newPassword: 'new-strong-password',
      }),
    ).toEqual({
      valid: true,
      errors: { currentPassword: null, newPassword: null },
    });
  });
});
