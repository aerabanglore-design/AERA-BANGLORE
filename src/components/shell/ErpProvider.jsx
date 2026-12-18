'use client';
// Gatekeeper for every ERP screen: checks the signed-in user is an admin, loads the company file,
// runs first-time setup, then renders the app shell. In demo mode it skips all of that.
import { useEffect, useRef, useState } from 'react';
import { DEMO } from '@/lib/env';
import { createSync } from '@/lib/sync/sync';
import { AuthShell, NotAdmin, FirstRun } from '@/features/auth';
import { Btn, Icon } from '@/components/ui';
import { AppShell } from './AppShell';

function LiveGate({ children }) {
  const [stage, setStage] = useState('checking'); const [db, setDb] = useState(null); const [email, setEmail] = useState(''); const [err, setErr] = useState('');
  const ref = useRef(null);
  if (!ref.current) ref.current = { cloud: { onStatus: null }, sync: null, mod: null };
  const signOut = async () => { await ref.current.mod?.auth.signOut(); window.location.assign('/login'); };

  const enter = async () => {
    setErr(''); setStage('checking');
    try {
      const mod = ref.current.mod || (ref.current.mod = await import('@/lib/sync/supabase-adapter'));
      const { auth, adapter } = mod;
      if (!ref.current.sync) ref.current.sync = createSync(adapter, (s, e) => ref.current.cloud.onStatus?.(s, e));
      const user = await auth.user();
      if (!user) { window.location.assign('/login'); return; }
      setEmail(user.email); Object.assign(ref.current.cloud, { email: user.email, auth, signOut });
      await auth.acceptInvite();
      if (!(await auth.isAdmin())) { setStage('notadmin'); return; }
      setStage('loading');
      const d = await ref.current.sync.loadAll();
      if (!d) { setStage('firstrun'); return; }
      setDb(d); setStage('ready');
    } catch (x) { setErr(ref.current.mod ? ref.current.mod.niceError(x.message) : x.message); setStage('error'); }
  };
  useEffect(() => {
    enter();
    let sub; import('@/lib/sync/supabase-adapter').then(({ auth }) => { sub = auth.onChange((event) => { if (event === 'SIGNED_OUT') window.location.assign('/login'); }); });
    return () => sub?.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'notadmin') return <NotAdmin email={email} recheck={enter} signOut={signOut} />;
  if (stage === 'firstrun') return <FirstRun start={async (d) => { await ref.current.sync.replaceAll(d); setDb(d); setStage('ready'); }} />;
  if (stage === 'error') return <AuthShell title="Couldn't open the company file" foot={<button className="linkbtn" onClick={signOut}>Sign out</button>}><div className="alert a-red"><Icon n="alert" /><div>{err}</div></div><Btn v="primary" onClick={enter}>Try again</Btn></AuthShell>;
  if (stage !== 'ready') return <AuthShell title={stage === 'loading' ? 'Opening company file…' : 'Signing in…'} />;
  return <AppShell initial={db} sync={ref.current.sync} cloud={ref.current.cloud}>{children}</AppShell>;
}

export function ErpProvider({ children }) {
  // Demo: everything lives in this browser (localStorage) with sample data.
  if (DEMO) return <AppShell>{children}</AppShell>;
  return <LiveGate>{children}</LiveGate>;
}
