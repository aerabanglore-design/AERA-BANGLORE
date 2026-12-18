// Storage adapter for the sync engine (lib/sync/sync.js) backed by the Supabase `records` table,
// plus the auth / admin calls the app needs.
import { getSupabase } from '@/lib/supabase/client';

const T = 'records';
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const maxTs = (rows) => rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
const sb = () => getSupabase();

export const adapter = {
  async fetchAll() {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const page = ok(await sb().from(T).select('collection,id,data,updated_at').order('collection').order('id').range(i, i + 999));
      out.push(...page); if (page.length < 1000) break;
    }
    return out;
  },
  async upsert(rows) {
    let m = '';
    for (const c of chunks(rows, 250)) { const d = ok(await sb().from(T).upsert(c, { onConflict: 'collection,id' }).select('updated_at')); const t = maxTs(d); if (t > m) m = t; }
    return m;
  },
  async remove(keys) {
    const by = {}; for (const k of keys) (by[k.collection] = by[k.collection] || []).push(k.id);
    for (const [c, ids] of Object.entries(by)) for (const part of chunks(ids, 200)) ok(await sb().from(T).delete().eq('collection', c).in('id', part));
  },
  async changesSince(ts) {
    const rows = ok(await sb().from(T).select('collection,id,data,updated_at').gte('updated_at', ts).order('updated_at').limit(5000));
    const deleted = ok(await sb().from('records_history').select('collection,id').eq('op', 'DELETE').gte('changed_at', ts).limit(5000));
    return { rows, deleted, maxTs: maxTs(rows) };
  },
};

const callback = (next) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
export const auth = {
  user: async () => (await sb().auth.getUser()).data.user,
  onChange: (cb) => sb().auth.onAuthStateChange((event, s) => cb(event, s)).data.subscription,
  signIn: async (email, password) => ok(await sb().auth.signInWithPassword({ email, password })),
  signUp: async (email, password) => ok(await sb().auth.signUp({ email, password, options: { emailRedirectTo: callback('/dashboard') } })),
  reset: async (email) => ok(await sb().auth.resetPasswordForEmail(email, { redirectTo: callback('/reset-password') })),
  setPassword: async (password) => ok(await sb().auth.updateUser({ password })),
  signOut: async () => { await sb().auth.signOut(); },
  isAdmin: async () => ok(await sb().rpc('is_admin')),
  acceptInvite: async () => ok(await sb().rpc('accept_invite')),
  claimFirst: async (code) => ok(await sb().rpc('claim_first_admin', { setup_code: code })),
  admins: async () => ({ admins: ok(await sb().from('admins').select('user_id,email,created_at').order('created_at')), invites: ok(await sb().from('admin_invites').select('email,created_at').order('created_at')) }),
  invite: async (email) => ok(await sb().from('admin_invites').insert({ email: email.trim().toLowerCase() })),
  cancelInvite: async (email) => ok(await sb().from('admin_invites').delete().eq('email', email)),
  removeAdmin: async (uid) => ok(await sb().from('admins').delete().eq('user_id', uid)),
};

/** Friendly message for common auth / network errors. */
export const niceError = (m = '') => (/Invalid login/i.test(m) ? 'Wrong email or password.' : /Email not confirmed/i.test(m) ? 'Please confirm your email first – check your inbox for the link.' : /already registered/i.test(m) ? 'This email already has an account. Sign in instead.' : /Password should/i.test(m) ? 'Password must be at least 8 characters.' : /fetch/i.test(m) ? 'Cannot reach the server. Check your internet connection.' : m);
