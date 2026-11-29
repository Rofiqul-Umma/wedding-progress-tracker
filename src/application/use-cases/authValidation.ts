export type DisplayNameError = 'required' | 'tooShort' | 'tooLong';
export type EmailError = 'required' | 'invalid';
export type PasswordError = 'required' | 'tooShort' | 'tooLong';
export type ChangePasswordError = PasswordError | 'samePassword';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_DISPLAY_NAME_LENGTH = 2;
export const MAX_DISPLAY_NAME_LENGTH = 64;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Normalize an email address for storage, lookups, and comparisons. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Validate a user's display name without restricting international Unicode characters. */
export function validateDisplayName(name: string): DisplayNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'required';
  const length = Array.from(trimmed).length;
  if (length < MIN_DISPLAY_NAME_LENGTH) return 'tooShort';
  if (length > MAX_DISPLAY_NAME_LENGTH) return 'tooLong';
  return null;
}

/** Validate an email address format beyond bare `input[type=email]`. */
export function validateEmail(email: string): EmailError | null {
  const trimmed = normalizeEmail(email);
  if (!trimmed) return 'required';
  if (trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) return 'invalid';
  return null;
}

/** Validate a password's presence and length bounds. */
export function validatePassword(password: string): PasswordError | null {
  if (!password) return 'required';
  if (password.length < MIN_PASSWORD_LENGTH) return 'tooShort';
  if (password.length > MAX_PASSWORD_LENGTH) return 'tooLong';
  return null;
}

export interface RegistrationValidationResult {
  valid: boolean;
  errors: {
    displayName: DisplayNameError | null;
    email: EmailError | null;
    password: PasswordError | null;
  };
}

/** Validate registration payload fields together. */
export function validateRegistrationInput(input: {
  displayName: string;
  email: string;
  password: string;
}): RegistrationValidationResult {
  const displayName = validateDisplayName(input.displayName);
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);
  return {
    valid: !displayName && !email && !password,
    errors: { displayName, email, password },
  };
}

export interface ChangePasswordValidationResult {
  valid: boolean;
  errors: {
    currentPassword: 'required' | null;
    newPassword: ChangePasswordError | null;
  };
}

/** Validate a self-service password change request. */
export function validateChangePasswordInput(input: {
  currentPassword: string;
  newPassword: string;
}): ChangePasswordValidationResult {
  const currentPassword = input.currentPassword ? null : 'required';
  let newPassword: ChangePasswordError | null = validatePassword(input.newPassword);
  if (!newPassword && input.currentPassword && input.newPassword === input.currentPassword) {
    newPassword = 'samePassword';
  }
  return {
    valid: !currentPassword && !newPassword,
    errors: { currentPassword, newPassword },
  };
}

export type MappedAuthError =
  | 'invalidCredentials'
  | 'emailExists'
  | 'tooManyRequests'
  | 'weakPassword'
  | 'network'
  | 'permission'
  | 'configuration'
  | 'generic';

/** Map Firebase Auth or `/api/auth/*` error codes into localized i18n error keys. */
export function mapAuthErrorCode(error: unknown): MappedAuthError {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : error instanceof Error
        ? error.message
        : '';

  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found') ||
    code.includes('invalid-email') ||
    code.includes('invalid_email')
  ) {
    return 'invalidCredentials';
  }
  if (code.includes('email_exists') || code.includes('email-already-in-use')) {
    return 'emailExists';
  }
  if (code.includes('too-many-requests')) return 'tooManyRequests';
  if (code.includes('weak-password') || code.includes('weak_password')) return 'weakPassword';
  if (code.includes('network')) return 'network';
  if (code.includes('permission-denied')) return 'permission';

  const configuration =
    code.includes('unauthorized-domain') ||
    code.includes('operation-not-allowed') ||
    code.includes('argument-error') ||
    code.includes('invalid-api-key') ||
    code.includes('configuration-not-found');
  return configuration ? 'configuration' : 'generic';
}
