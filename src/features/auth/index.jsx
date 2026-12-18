'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, Input, Icon, BrandMark } from '@/components/ui';
import { TODAY } from '@/lib/domain/util';
import { buildSeed, buildFresh } from '@/lib/domain/seed';
import { auth, niceError } from '@/lib/sync/supabase-adapter';

export function AuthShell({ title, sub, children, foot }) {
  return <div className="auth"><div className="auth-card">
    <div className="auth-brand"><BrandMark size={36} /><div><b>Aera Bengaluru</b><small>Aera Consumer Products · ERP</small></div></div>
    <h1>{title}</h1>{sub && <p className="muted">{sub}</p>}{children}{foot && <div className="auth-foot">{foot}</div>}
  </div></div>;
}
const Err = ({ e }) => (e ? <div className="alert a-red" role="alert"><Icon n="alert" /><div>{e}</div></div> : null);
const Ok = ({ m }) => (m ? <div className="alert a-green" role="status"><Icon n="check" /><div>{m}</div></div> : null);

export function SignIn() {
  const router = useRouter(); const sp = useSearchParams();
  const [mode, setMode] = useState('in'); const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(sp.get('error') === 'link' ? 'That link has expired or was already used. Sign in, or request a new one.' : ''); const [msg, setMsg] = useState('');
  const next = sp.get('next'); const dest = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setMsg(''); setBusy(true);
    try {
      if (mode === 'in') { await auth.signIn(email, pw); router.replace(dest); router.refresh(); return; }
      if (mode === 'up') { const r = await auth.signUp(email, pw); if (r.session) { router.replace('/dashboard'); router.refresh(); return; } setMsg('Account created. Open the confirmation link we emailed you, then sign in.'); }
      else { await auth.reset(email); setMsg('If this email has an account, a reset link is on its way.'); }
    } catch (x) { setErr(niceError(x.message)); }
    setBusy(false);
  };
  return <AuthShell title={mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your login' : 'Reset password'} sub={mode === 'up' ? 'Only invited admins (or the first admin with the setup code) can open the company data.' : undefined}
    foot={mode === 'in' ? <><button className="linkbtn" onClick={() => setMode('up')}>Create a login</button><button className="linkbtn" onClick={() => setMode('reset')}>Forgot password?</button></> : <button className="linkbtn" onClick={() => setMode('in')}>Back to sign in</button>}>
    <form className="auth-form" onSubmit={submit}>
      <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      {mode !== 'reset' && <Field label="Password" hint={mode === 'up' ? 'At least 8 characters' : undefined}><Input type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>}
      <Err e={err} /><Ok m={msg} />
      <Btn v="primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create login' : 'Send reset link'}</Btn>
    </form>
  </AuthShell>;
}

export function NewPassword() {
  const router = useRouter(); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return <AuthShell title="Choose a new password"><form className="auth-form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await auth.setPassword(pw); router.replace('/dashboard'); } catch (x) { setErr(niceError(x.message)); setBusy(false); } }}>
    <Field label="New password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
    <Err e={err} /><Btn v="primary" type="submit" disabled={busy}>Save password</Btn></form></AuthShell>;
}

export function NotAdmin({ email, recheck, signOut }) {
  const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const claim = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await auth.claimFirst(code.trim()); recheck(); }
    catch (x) { setErr(/already exists/.test(x.message) ? 'The first admin is already set up. Ask them to invite you.' : /Wrong setup code/.test(x.message) ? 'That setup code is not right.' : niceError(x.message)); }
    setBusy(false);
  };
  return <AuthShell title="Access needed" sub={`You're signed in as ${email}, but this login can't open the company data yet.`} foot={<button className="linkbtn" onClick={signOut}>Sign out</button>}>
    <div className="auth-box"><b>Invited by an admin?</b><p className="muted sm">Ask them to add <b>{email}</b> under Settings → Logins, then:</p><Btn onClick={recheck}>Check again</Btn></div>
    <form className="auth-box auth-form" onSubmit={claim}>
      <b>Setting up for the first time?</b><p className="muted sm">Enter the one-time setup code. It only works once, for the first admin.</p>
      <Field label="Setup code"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SD-XXXXXXXX" required /></Field>
      <Err e={err} /><Btn v="primary" type="submit" disabled={busy}>Become first admin</Btn>
    </form>
  </AuthShell>;
}

export function FirstRun({ start }) {
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [name, setName] = useState('');
  const begin = async (kind) => {
    setErr(''); setBusy(kind);
    try {
      const db = kind === 'fresh' ? buildFresh(TODAY) : buildSeed();
      const n = name.trim();
      if (kind === 'fresh' && n) Object.assign(db.settings.company, { name: n, legal: n, logo: n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() });
      await start(db);
    } catch (x) { setErr(niceError(x.message)); setBusy(''); }
  };
  return <AuthShell title="Set up your company file" sub="The database is empty. Choose how to start. This is done once.">
    <div className="auth-box auth-form"><b>Start fresh (for real use)</b><p className="muted sm">No customers or transactions. Starts with the refill, machine and battery list, which you can edit. Add opening balances for customers, suppliers, cash and bank.</p>
      <Field label="Company name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aera Bengaluru" /></Field>
      <Btn v="primary" disabled={!!busy} onClick={() => begin('fresh')}>{busy === 'fresh' ? 'Setting up…' : 'Start fresh'}</Btn></div>
    <div className="auth-box"><b>Load sample data (for training)</b><p className="muted sm">About 25 customers and 3 months of renewals, bills and accounts. Not for real use – the sample numbers mix into the books.</p><Btn disabled={!!busy} onClick={() => begin('sample')}>{busy === 'sample' ? 'Loading…' : 'Load sample data'}</Btn></div>
    <Err e={err} />
  </AuthShell>;
}
