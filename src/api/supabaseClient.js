import { createClient } from '@supabase/supabase-js';

// Unlike the Base44 client, nothing here is injected by a host page. Both values
// come from the build environment, so they must be set in Vercel BEFORE the build
// that ships them — Vite inlines VITE_* at build time, not at runtime.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  // Fail loudly at module load. The alternative is a client that constructs fine
  // and then returns "Invalid API key" on every query, which is far harder to
  // trace back to a missing Vercel env var.
  throw new Error(
    'Supabase is not configured: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must ' +
      'be set at build time. Set them in Vercel (Project Settings -> Environment ' +
      'Variables) and redeploy — changing them does not rebuild existing deployments.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Session lives in localStorage and is refreshed in the background, so a
    // reload keeps the user signed in without any token in the URL.
    persistSession: true,
    autoRefreshToken: true,
    // Needed for the OAuth/magic-link callback, which returns the session in the
    // URL fragment. This is the external-origin equivalent of the Base44
    // ?access_token= query param that app-params.js reads.
    detectSessionInUrl: true,
    storageKey: 'matrixhr.auth',
  },
});
