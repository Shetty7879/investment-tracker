import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase environment variables. Check .env.local'
  );
}

/**
 * Snapshot auth-related URL parameters before GoTrueClient initialization
 * strips recovery tokens or errors from `window.location`.
 */
const readInitialUrlAuthInfo = () => {
  if (typeof window === 'undefined') {
    return {
      hasRecoveryParam: false,
      urlError: null as string | null,
      isResetPath: false,
    };
  }

  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const searchParams = new URLSearchParams(window.location.search);

  const type = hashParams.get('type') || searchParams.get('type');
  const rawError =
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    hashParams.get('error') ||
    searchParams.get('error');

  return {
    hasRecoveryParam: type === 'recovery',
    urlError: rawError ? rawError.replace(/\+/g, ' ') : null,
    isResetPath: window.location.pathname === '/reset-password',
  };
};

export const initialUrlAuthInfo = readInitialUrlAuthInfo();

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey
);

let recoveryEventDetected = initialUrlAuthInfo.hasRecoveryParam;

// Register immediately at module load so PASSWORD_RECOVERY is never missed
// if GoTrueClient emits it before React effects subscribe.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    recoveryEventDetected = true;
  } else if (event === 'SIGNED_OUT') {
    recoveryEventDetected = false;
  }
});

export const wasPasswordRecoveryDetected = () => recoveryEventDetected;

export const clearPasswordRecoveryFlag = () => {
  recoveryEventDetected = false;
};

/**
 * Builds the redirect URL passed to `supabase.auth.resetPasswordForEmail()`.
 * Uses `VITE_SITE_URL` if configured in production, otherwise the current origin.
 */
export const getPasswordResetRedirectUrl = (): string => {
  const configuredSiteUrl =
    typeof import.meta.env.VITE_SITE_URL === 'string'
      ? import.meta.env.VITE_SITE_URL.trim()
      : '';
  const baseUrl = configuredSiteUrl
    ? configuredSiteUrl.replace(/\/+$/, '')
    : window.location.origin;

  return `${baseUrl}/reset-password`;
};
