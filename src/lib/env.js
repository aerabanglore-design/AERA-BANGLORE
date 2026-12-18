// Public configuration. Both Supabase values are safe in the browser: access is enforced by row-level security.
export const DEMO = process.env.NEXT_PUBLIC_DATA_MODE === 'demo';
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
export function assertSupabaseEnv() {
  if (!DEMO && (!SUPABASE_URL || !SUPABASE_KEY)) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local, or set NEXT_PUBLIC_DATA_MODE=demo.');
}
