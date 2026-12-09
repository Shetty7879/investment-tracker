import { createClient } from '@supabase/supabase-js';
import { parseAuthUrlState } from './authRecovery';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase environment variables. Check .env.local'
  );
}

// Capture recovery/error URL parameters BEFORE createClient() clears hash/code from location
export const initialAuthUrlState =
  typeof window !== 'undefined'
    ? parseAuthUrlState({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
      })
    : parseAuthUrlState();

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
