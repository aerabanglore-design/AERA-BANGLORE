'use client';
// The signed-in layout: sidebar, top bar, global search, notifications, drawers/modals and the shared
// app context (db, act, go, open, toast, confirm) that every screen reads through useApp().
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Ctx, useApp, Icon, BrandMark, Btn, Badge, Modal, Drawer, Menu, Avatar, Empty } from '@/components/ui';
import { TODAY, clone, inr, fmtDate } from '@/lib/domain/util';
import { find, isOverdue, OPEN_JOB } from '@/lib/domain/engine';
import { buildSeed } from '@/lib/domain/seed';
import { custName } from '@/lib/domain/lookups';
import { NAV, hrefFor, screenBySlug, screenByKey, paramsFrom } from '@/lib/routes';
import { InstallPrompt } from './InstallPrompt';
import { PAGES, OVERLAYS, MODALS } from './registry';

const DEMO_KEY = 'aera-demo-v1';
const loadDemo = () => { try { const s = localStorage.getItem(DEMO_KEY); if (s) return JSON.parse(s); } catch { /* storage blocked */ } return buildSeed(); };

class ScreenGuard extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error('Screen error', err, info?.componentStack); }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="soon"><Icon n="alert" /><b>This screen hit a problem</b><p className="muted">Your data is safe. Go to another page, or reload. If it keeps happening, note what you clicked and report it.</p><Btn onClick={() => this.setState({ err: null })}>Try again</Btn></div>;
  }
}

export function AppShell({ initial, sync, cloud, children }) {
  const [db, setDb] = useState(initial || null);
  useEffect(() => { if (!initial) setDb(loadDemo()); }, [initial]);
  if (!db) return <div className="auth"><p className="muted">Loading…</p></div>;
  return <Shell db={db} setDb={setDb} sync={sync} cloud={cloud}>{children}</Shell>;
}

function Shell({ db, setDb, sync, cloud, children }) {
  const router = useRouter(); const pathname = usePathname(); const search = useSearchParams();
  const [syncState, setSyncState] = useState('saved'); const dbRef = useRef(db); dbRef.current = db;
  const [overlays, setOverlays] = useState([]); const [modal, setModal] = useState(null);
  const [toasts, setToasts] = useState([]); const [dlg, setDlg] = useState(null);
  const [col, setCol] = useState(false); const [mob, setMob] = useState(false); const [notif, setNotif] = useState(false); const [help, setHelp] = useState(false); const [srch, setSrch] = useState(false);
  const current = screenBySlug(pathname.split('/')[1] || '')?.key || '';
  const me = find(db.employees, db.session.userId) || { name: 'Admin', role: 'Owner / Super Admin' };

  const can = useCallback(() => true, []); // single role: Super Admin
  const toast = useCallback((msg, tone) => { const id = Math.random(); setToasts((t) => [...t, { id, msg, tone }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200); }, []);
  const act = useCallback((fn, msg) => {
    const n = clone(dbRef.current); const r = fn(n); dbRef.current = n; setDb(n);
    if (sync) sync.schedule(n); else { try { localStorage.setItem(DEMO_KEY, JSON.stringify(n)); } catch { /* storage full or blocked */ } }
    if (msg) toast(msg); return r;
  }, [toast, sync, setDb]);
  const go = useCallback((page, params = {}) => { setMob(false); setOverlays([]); router.push(hrefFor(page, params)); window.scrollTo(0, 0); }, [router]);
  const open = useCallback((kind, id) => {
    if (MODALS[kind]) setModal({ kind, params: id || {} });
    else if (kind === 'page') go(id);
    else if (!OVERLAYS[kind]) toast('That item cannot be opened here');
    else setOverlays((o) => [...o.filter((x) => !(x.kind === kind && x.id === id)), { kind, id }]);
  }, [go, toast]);
  const confirm = useCallback((o) => new Promise((res) => setDlg({ ...o, res })), []);

  // Sync status from the cloud engine
  useEffect(() => { if (!cloud) return; cloud.onStatus = (s, e) => { setSyncState(s); if (s === 'error') console.warn('Save failed', e); }; }, [cloud]);
  // Pick up changes made by other admins; warn before closing with unsaved changes
  useEffect(() => {
    if (!sync) return; let busy = false;
    const tick = async () => { if (busy || document.hidden) return; busy = true; try { const n = await sync.pull(dbRef.current); if (n) { dbRef.current = n; setDb(n); } } catch { /* retry next tick */ } busy = false; };
    const iv = setInterval(tick, 30000); window.addEventListener('focus', tick);
    const warn = (e) => { if (sync.pending()) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', warn);
    return () => { clearInterval(iv); window.removeEventListener('focus', tick); window.removeEventListener('beforeunload', warn); };
  }, [sync, setDb]);
  // Close drawers and the mobile menu when the page changes
  useEffect(() => { setOverlays([]); setMob(false); setSrch(false); }, [pathname]);
  // Lock page scroll behind the open mobile menu
  useEffect(() => { if (!mob) return; const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, [mob]);

  const ctx = { db, act, go, open, toast, confirm, me, can, route: { page: current, params: Object.fromEntries(search.entries()) }, cloud };
  const unread = db.notifications.filter((n) => !n.read).length;
  const counts = { invoices: db.invoices.filter((i) => isOverdue(db, i)).length, renewals: db.jobs.filter((j) => j.type === 'Renewal' && OPEN_JOB.includes(j.status) && j.dueDate < TODAY).length };
  const signOut = async () => { if (sync?.pending() && !(await confirm({ title: 'Sign out?', body: 'Some changes are still saving. Signing out now may lose them.', ok: 'Sign out anyway', danger: true }))) return; cloud.signOut(); };
  const resetDemo = async () => { if (await confirm({ title: 'Reset demo data?', body: 'All changes made in this browser are discarded and the sample dataset is restored.', ok: 'Reset', danger: true })) { const s = buildSeed(); dbRef.current = s; setDb(s); try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ } go('dashboard'); toast('Demo data restored'); } };

  return <Ctx.Provider value={ctx}>
    <div className="app">
      {mob && <div className="scrim" onClick={() => setMob(false)} />}
      <aside className={'side' + (col ? ' col' : '') + (mob ? ' open' : '')} aria-label="Main navigation">
        <div className="brand">{!db.settings.company.logo || db.settings.company.logo === 'AB' || db.settings.company.logo === 'SD' ? <BrandMark size={32} /> : <span className="logo">{db.settings.company.logo}</span>}<div><b>Aera Bengaluru</b><small>{db.settings.company.name}</small></div></div>
        <nav className="nav">
          {NAV.map(([g, items]) => <div className="ng" key={g}><span>{g}</span>
            {items.map(([k, l, ic]) => <a key={k} href={hrefFor(k)} className={'ni' + (current === k ? ' on' : '')} aria-current={current === k ? 'page' : undefined} title={col ? l : undefined}
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(k); }}><Icon n={ic} /><span>{l}</span>{counts[k] > 0 && <em className="cnt">{counts[k]}</em>}</a>)}
          </div>)}
        </nav>
        <div className="side-f deskonly"><button className="ni" onClick={() => setCol(!col)}><Icon n="sidebar" /><span>Collapse</span></button></div>
      </aside>
      <div className="main">
        {!cloud && <div className="banner"><Icon n="alert" s={14} /><b>Demo mode</b><span>Sample data · today is set to {fmtDate(TODAY)} · payments and messages are simulated · changes are saved in this browser only</span></div>}
        {cloud && syncState === 'error' && <div className="banner a-red-b" role="alert"><Icon n="alert" s={14} /><b>Not saved yet</b><span>Can&apos;t reach the server. Your last changes are kept on this screen and will be retried every few seconds. Don&apos;t close this tab.</span></div>}
        <header className="top">
          <Btn v="ghost" icon="menu" className="mobonly" aria-label="Open menu" onClick={() => setMob(true)} />
          <b className="top-title">{screenByKey(current)?.title || 'Aera Bengaluru'}</b>
          <GlobalSearch open={srch} onClose={() => setSrch(false)} />
          <span className="sp" />
          <Btn v="ghost" icon="search" className="mobonly" aria-label="Search" onClick={() => setSrch(true)} />
          {cloud && <span className={'sync sync-' + syncState} role="status" title={syncState === 'saved' ? 'All changes saved' : syncState === 'saving' ? 'Saving…' : 'Not saved – retrying'}><Icon n={syncState === 'error' ? 'alert' : 'check'} s={14} /><span className="deskonly">{syncState === 'saved' ? 'Saved' : syncState === 'saving' ? 'Saving…' : 'Retrying'}</span></span>}
          <Menu btn={<Btn v="primary" icon="plus" aria-label="Create"><span className="deskonly">Create</span></Btn>} items={[{ label: 'Customer', icon: 'users', onClick: () => open('customer-new') }, { label: 'New site / installation', icon: 'repeat', onClick: () => open('sub-new') }, { label: 'Purchase', icon: 'cart', onClick: () => go('purchase-orders', { new: true }) }, '-', { label: 'Payment', icon: 'card', onClick: () => open('payment-new', {}) }, { label: 'Expense', icon: 'wallet', onClick: () => open('expense-new') }]} />
          <span style={{ position: 'relative' }}><Btn v="ghost" icon="bell" aria-label="Notifications" onClick={() => setNotif(true)} />{unread > 0 && <span className="dot" />}</span>
          <Btn v="ghost" icon="help" aria-label="Help" onClick={() => setHelp(true)} className="deskonly" />
          <Menu btn={<button className="btn btn-ghost" style={{ gap: 8 }}><Avatar name={me.name} /><span className="deskonly" style={{ textAlign: 'left', lineHeight: 1.2 }}><b style={{ fontSize: 13 }}>{cloud ? cloud.email : me.name}</b><br /><span className="muted sm">{me.role}</span></span></button>}
            items={[{ label: 'Settings', icon: 'settings', onClick: () => go('settings') }, cloud ? { label: 'Sign out', icon: 'logout', onClick: signOut } : { label: 'Reset demo data', icon: 'refresh', danger: true, onClick: resetDemo }]} />
        </header>
        <main className="content"><ScreenGuard key={pathname + search.toString()}>{children}</ScreenGuard></main>
      </div>
      <BottomNav current={current} counts={counts} go={go} onMore={() => setMob(true)} moreOn={mob} />
    </div>
    {overlays.map((o, i) => { const C = OVERLAYS[o.kind]; return C ? <C key={o.kind + o.id} id={o.id} onClose={() => setOverlays((x) => x.filter((_, j) => j !== i))} /> : null; })}
    {modal && MODALS[modal.kind] && React.createElement(MODALS[modal.kind], { params: modal.params, onClose: () => setModal(null) })}
    {notif && <Notifications onClose={() => setNotif(false)} />}
    {help && <Modal open title="Quick guide" sub="The everyday flows" onClose={() => setHelp(false)}><ol className="help">{HELP.map(([t, s], i) => <li key={i}><b>{t}</b><span className="muted sm">{s}</span></li>)}</ol></Modal>}
    {dlg && <Modal open size="sm" title={dlg.title} onClose={() => { dlg.res(false); setDlg(null); }} footer={<><Btn onClick={() => { dlg.res(false); setDlg(null); }}>Cancel</Btn><Btn v={dlg.danger ? 'danger' : 'primary'} onClick={() => { dlg.res(true); setDlg(null); }}>{dlg.ok || 'Confirm'}</Btn></>}><p style={{ margin: 0 }}>{dlg.body}</p></Modal>}
    <InstallPrompt />
    <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={'toast ' + (t.tone || '')}><Icon n={t.tone === 'red' ? 'alert' : 'check'} />{t.msg}</div>)}</div>
  </Ctx.Provider>;
}

const HELP = [
  ['Buy stock on credit or cash', 'Purchases → New purchase → add machines / refills / batteries → choose On credit or Paid. Pay the supplier later (part payments allowed).'],
  ['New customer & installation', 'Customers → Add customer → New site: machine Free or Charged, refill rate, free batteries → installation job → Complete: first bill raised, Paid or Not paid.'],
  ['Monthly renewal', 'Renewals → Overdue tab → pick staff → Complete: refills used, this month’s rate, free batteries, Paid / Part paid / Not paid.'],
  ['Rate change', 'At any renewal enter a new rate; it becomes the customer’s rate for future months. Or Site → Change refill rate.'],
  ['Customer pays several bills together', 'Payments Received → Record payment → tick two or more bills. Short by a little? Tick “Settle the rest as discount”.'],
  ['Cash, bank and cheques', 'Cash & Bank → deposit, withdraw, transfer; mark cheques cleared or bounced.'],
  ['Payroll', 'Payroll → Run this month → adjust LOP / bonus / advance → Mark salaries paid.'],
  ['Books', 'Accounts → Profit & Loss, Balance Sheet, Cash Flow, GST. Day Book & Registers for your accountant.'],
];

function GlobalSearch({ open: shown, onClose }) {
  const { db, open } = useApp(); const [q, setQ] = useState(''); const [o, setO] = useState(false); const inp = useRef(null);
  useEffect(() => { if (shown) inp.current?.focus(); }, [shown]);
  const res = useMemo(() => {
    if (q.length < 2) return []; const s = q.toLowerCase(); const r = [];
    db.customers.forEach((c) => (c.name + c.id + (c.business || '') + (c.phone || '')).toLowerCase().includes(s) && r.push({ k: 'customer', id: c.id, t: c.name, m: `Customer · ${c.id}`, ic: 'users' }));
    db.subscriptions.forEach((x) => (x.id + custName(db, x.customerId)).toLowerCase().includes(s) && r.push({ k: 'subscription', id: x.id, t: x.id, m: `Site · ${custName(db, x.customerId)}`, ic: 'repeat' }));
    db.invoices.forEach((x) => (x.number + custName(db, x.customerId)).toLowerCase().includes(s) && r.push({ k: 'invoice', id: x.id, t: x.number, m: `Bill · ${custName(db, x.customerId)} · ${inr(x.total)}`, ic: 'receipt' }));
    db.jobs.forEach((x) => x.id.toLowerCase().includes(s) && r.push({ k: 'job', id: x.id, t: x.id, m: `${x.type} · ${custName(db, x.customerId)}`, ic: 'droplet' }));
    db.payments.forEach((x) => (x.id + (x.reference || '')).toLowerCase().includes(s) && r.push({ k: 'payment', id: x.id, t: x.id, m: `Payment · ${inr(x.amount)}`, ic: 'card' }));
    NAV.flatMap((g) => g[1]).forEach(([k, l, ic]) => l.toLowerCase().includes(s) && r.push({ k: 'page', id: k, t: l, m: 'Go to page', ic }));
    return r.slice(0, 12);
  }, [q, db]);
  return <div className={'gsearch' + (shown ? ' open' : '')}><div className="search"><Icon n="search" s={15} /><input ref={inp} type="search" enterKeyHint="search" aria-label="Search everything" placeholder="Search customers, bills, jobs…" value={q} onChange={(e) => { setQ(e.target.value); setO(true); }} onFocus={() => setO(true)} onBlur={() => setTimeout(() => { setO(false); if (!q) onClose?.(); }, 150)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); onClose?.(); e.currentTarget.blur(); } }} />{shown && <button className="clr mobonly" onMouseDown={(e) => { e.preventDefault(); setQ(''); onClose?.(); }} aria-label="Close search"><Icon n="x" s={16} /></button>}</div>
    {o && q.length >= 2 && <div className="gres">{res.length ? res.map((r, i) => <button key={i} onMouseDown={() => { open(r.k, r.id); setQ(''); onClose?.(); }}><Icon n={r.ic} /><b>{r.t}</b><em>{r.m}</em></button>) : <div className="muted sm" style={{ padding: 10 }}>No results for “{q}”</div>}</div>}
  </div>;
}

const TABS = [['dashboard', 'Home', 'dashboard'], ['renewals', 'Renewals', 'refresh'], ['customers', 'Customers', 'users'], ['invoices', 'Bills', 'receipt']];
/** Phone-only bottom tab bar: the four most-used screens plus "More" (opens the full menu). */
function BottomNav({ current, counts, go, onMore, moreOn }) {
  const inTabs = TABS.some(([k]) => k === current);
  return <nav className="bnav" aria-label="Quick navigation">
    {TABS.map(([k, l, ic]) => <a key={k} href={hrefFor(k)} className={current === k ? 'on' : undefined} aria-current={current === k ? 'page' : undefined}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(k); }}><Icon n={ic} s={20} /><span>{l}</span>{counts[k] > 0 && <em>{counts[k] > 99 ? '99+' : counts[k]}</em>}</a>)}
    <button type="button" className={moreOn || !inTabs ? 'on' : undefined} onClick={onMore} aria-label="More screens"><Icon n="menu" s={20} /><span>More</span></button>
  </nav>;
}

function Notifications({ onClose }) {
  const { db, act, go } = useApp();
  return <Drawer open title="Notifications" sub={`${db.notifications.filter((n) => !n.read).length} unread`} onClose={onClose} footer={<Btn onClick={() => act((d) => d.notifications.forEach((n) => (n.read = true)), 'All marked read')}>Mark all read</Btn>}>
    {db.notifications.length ? <ul className="list">{db.notifications.map((n) => <li key={n.id} className="clickable" onClick={() => { act((d) => { const x = d.notifications.find((y) => y.id === n.id); if (x) x.read = true; }); if (n.link?.page) go(n.link.page); onClose(); }}>{!n.read && <span className="dot" style={{ position: 'static' }} />}<div className="meta"><b>{n.title}</b><span>{n.type} · {n.body}</span></div><span className="muted sm nowrap">{n.date.slice(5)}</span></li>)}</ul> : <Empty icon="bell" title="No notifications" />}
  </Drawer>;
}

/** Renders the screen for a URL slug, passing query params as `params`. */
export function Screen({ slug }) {
  const search = useSearchParams(); const s = screenBySlug(slug);
  if (!s || !PAGES[s.key]) return <Empty title="Page not found" />;
  return React.createElement(PAGES[s.key], { params: paramsFrom(search) });
}
