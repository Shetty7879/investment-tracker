/**
 * authRecovery.ts
 * Helpers for Supabase password recovery URL detection, redirect URL generation,
 * password strength validation, and recovery error formatting.
 */

export const RESET_PASSWORD_PATH = '/reset-password';
export const RECOVERY_SESSION_STORAGE_KEY = 'fridaytrack_recovery_mode_v1';

export interface AuthUrlState {
  isResetPath: boolean;
  type: string;
  hasRecoveryToken: boolean;
  tokenHash: string;
  code: string;
  hasError: boolean;
  errorCode: string;
  errorMessage: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  error: string;
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
    matches: boolean;
  };
}

/**
 * Resolve the active application origin cleanly.
 * Uses VITE_SITE_URL when set, otherwise window.location.origin.
 */
export function getAppOrigin(viteSiteUrl = '', windowOrigin = ''): string {
  const cleanEnv = String(viteSiteUrl || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/, '');

  if (cleanEnv) {
    return cleanEnv;
  }

  return String(windowOrigin || '')
    .trim()
    .replace(/\/+$/, '');
}

/**
 * Build the redirect URL passed to supabase.auth.resetPasswordForEmail().
 */
export function getPasswordResetRedirectUrl(
  viteSiteUrl = '',
  windowOrigin = ''
): string | undefined {
  const origin = getAppOrigin(viteSiteUrl, windowOrigin);
  if (!origin) return undefined;
  return `${origin}${RESET_PASSWORD_PATH}`;
}

/**
 * Parse pathname, query string, and hash fragment for Supabase recovery
 * tokens, PKCE codes, or recovery redirect errors.
 */
export function parseAuthUrlState(input?: {
  pathname?: string;
  search?: string;
  hash?: string;
}): AuthUrlState {
  const pathname = input?.pathname ?? '/';
  const search = input?.search ?? '';
  const hash = input?.hash ?? '';

  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;

  const searchParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const type = (
    hashParams.get('type') ||
    searchParams.get('type') ||
    ''
  ).toLowerCase();
  const accessToken = hashParams.get('access_token') || '';
  const tokenHash =
    searchParams.get('token_hash') || hashParams.get('token_hash') || '';
  const code = searchParams.get('code') || '';

  const error = hashParams.get('error') || searchParams.get('error') || '';
  const errorCode =
    hashParams.get('error_code') || searchParams.get('error_code') || '';
  const errorDescription =
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    '';

  const normalizedPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  const isResetPath = normalizedPath === RESET_PASSWORD_PATH;
  const hasError = Boolean(error || errorCode || errorDescription);

  const hasRecoveryToken =
    !hasError &&
    ((type === 'recovery' && Boolean(accessToken || tokenHash)) ||
      (isResetPath && Boolean(code)));

  let errorMessage = '';
  if (hasError) {
    const descLower = errorDescription.toLowerCase();
    if (
      errorCode === 'otp_expired' ||
      descLower.includes('expired') ||
      descLower.includes('invalid')
    ) {
      errorMessage =
        'Your password reset link is invalid or has expired. Please request a new reset link.';
    } else if (errorDescription) {
      errorMessage = errorDescription.replace(/\+/g, ' ');
    } else {
      errorMessage =
        'Unable to verify your password recovery link. Please request a new reset link.';
    }
  }

  return {
    isResetPath,
    type,
    hasRecoveryToken,
    tokenHash,
    code,
    hasError,
    errorCode,
    errorMessage,
  };
}

/**
 * Validate new password and confirm password fields against reasonable rules.
 */
export function validateNewPassword(
  newPassword = '',
  confirmPassword = ''
): PasswordValidationResult {
  const pwd = typeof newPassword === 'string' ? newPassword : '';
  const confirm = typeof confirmPassword === 'string' ? confirmPassword : '';

  const checks = {
    minLength: pwd.length >= 8,
    hasLetter: /[A-Za-z]/.test(pwd),
    hasNumber: /\d/.test(pwd),
    matches: Boolean(pwd) && pwd === confirm,
  };

  if (!pwd) {
    return { valid: false, error: 'Please enter a new password.', checks };
  }
  if (!checks.minLength) {
    return {
      valid: false,
      error: 'Password must be at least 8 characters long.',
      checks,
    };
  }
  if (!checks.hasLetter || !checks.hasNumber) {
    return {
      valid: false,
      error: 'Password must include at least one letter and one number.',
      checks,
    };
  }
  if (!confirm) {
    return {
      valid: false,
      error: 'Please confirm your new password.',
      checks,
    };
  }
  if (!checks.matches) {
    return {
      valid: false,
      error: 'Passwords do not match. Please enter the same password in both fields.',
      checks,
    };
  }

  return { valid: true, error: '', checks };
}

/**
 * Convert Supabase updateUser() password errors into clear user-facing messages.
 */
export function formatPasswordUpdateError(error: unknown): string {
  const errObj = error as { message?: string; code?: string } | null;
  const msg = String(errObj?.message || '');
  const code = String(errObj?.code || '');
  const lower = msg.toLowerCase();

  if (
    code === 'same_password' ||
    lower.includes('different from the old password')
  ) {
    return 'Your new password must be different from your current password.';
  }
  if (lower.includes('auth session missing') || lower.includes('session')) {
    return 'Your password recovery session has expired. Please request a new password reset link.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error: Unable to connect to Supabase. Please check your internet connection.';
  }
  return msg || 'Failed to update password. Please try again.';
}
