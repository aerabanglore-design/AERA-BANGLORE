import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_KEY, assertSupabaseEnv } from '@/lib/env';

let client;
/** Browser Supabase client (session kept in cookies so the server proxy can read it). */
export function getSupabase() {
  if (!client) { assertSupabaseEnv(); client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY); }
  return client;
}
