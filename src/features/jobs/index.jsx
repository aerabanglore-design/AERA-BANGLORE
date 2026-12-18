'use client';
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Drawer, Field, Input, Num, DateIn, Select, Textarea, Tabs, Seg, KV, Empty, D, Icon, Menu, FormModal, Avatar, validate , Next } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addDays, addMonths, diffDays, sum, uid, monthStart, monthKey, monthLabel, weekday, pd } from '@/lib/domain/util';
import { find, audit, notify, newJob, completeJob, generateServiceJobs, OPEN_JOB } from '@/lib/domain/engine';
import { CompleteVisit } from '@/features/renewals/index';
import { visitState, daysLate } from '@/lib/domain/renewals';
import { custName, empName, locName, locOf, prodName, techs, empOpts, custOpts, OWNERSHIP, JOB_STATUSES, DEVICE_STATUSES } from '@/lib/domain/lookups';

const jlog = (j, d, msg) => j.log.push({ t: `${TODAY} ${new Date().toTimeString().slice(0, 5)}`, msg: `${msg} (${find(d.employees, d.session.userId)?.name})` });

// ======================= Job drawer: the field workflow =======================
export function JobDrawer({ id, onClose }) {
  const { db, act, open, me } = useApp(); const j = find(db.jobs, id); const [m, setM] = useState(null);
  if (!j) return null;
  const sub = find(db.subscriptions, j.subId); const loc = locOf(db, j.customerId, j.locationId); const dev = j.deviceId ? find(db.devices, j.deviceId) : null;
  const upd = (fn, msg) => act((d) => { const x = find(d.jobs, id); fn(x, d); }, msg);
  const isOpen = OPEN_JOB.includes(j.status);
  const steps = ['Assigned', 'Accepted', 'In Progress', 'Completed']; const si = j.status === 'Completed' ? 3 : steps.indexOf(j.status === 'Rescheduled' ? 'Assigned' : j.status);
  return <Drawer open onClose={onClose} title={j.id} badge={<Badge s={j.status} />} sub={`${j.type} · ${j.customerId ? custName(db, j.customerId) : dev ? dev.id + ' (in store)' : ''}`}
    footer={isOpen && <div className="row wrap gap">
      {j.status === 'Scheduled' && <Btn v="primary" icon="user" onClick={() => setM('assign')}>Assign technician</Btn>}
      {['Assigned', 'Rescheduled'].includes(j.status) && <Btn v="primary" icon="check" onClick={() => upd((x, d) => { x.status = 'Accepted'; jlog(x, d, 'Accepted'); }, 'Job accepted')}>Accept</Btn>}
      {['Assigned', 'Accepted', 'Rescheduled'].includes(j.status) && <Btn v={j.status === 'Accepted' ? 'primary' : 'default'} icon="play" onClick={() => upd((x, d) => { x.status = 'In Progress'; x.startedAt = TODAY; jlog(x, d, 'Started · arrival recorded'); if (x.type === 'Maintenance' && x.deviceId) { const dv = find(d.devices, x.deviceId); if (dv.status === 'Damaged') dv.status = 'Under Maintenance'; } }, 'Job started · arrival recorded')}>Start job</Btn>}
      {j.status === 'In Progress' && <Btn v="primary" icon="check" onClick={() => setM('complete')}>Complete</Btn>}
      {j.status !== 'Scheduled' && <Btn icon="alert" onClick={() => setM('fail')}>Failed visit</Btn>}
      <Menu items={[{ label: 'Reassign technician', icon: 'user', onClick: () => setM('assign') }, { label: 'Reschedule', icon: 'calendar', onClick: () => setM('resched') }, '-', { label: 'Cancel job', icon: 'ban', danger: true, onClick: () => upd((x, d) => { x.status = 'Cancelled'; jlog(x, d, 'Cancelled'); }, 'Job cancelled') }]} />
    </div>}>
    {j.status !== 'Failed Visit' && j.status !== 'Cancelled' && <ol className="stepper">{steps.map((s, i) => <li key={s} className={i <= si ? 'done' : ''}>{s}</li>)}</ol>}
    <Next>{{ Scheduled: 'Assign a technician.', Assigned: 'The technician accepts the job, then starts it on arrival.', Rescheduled: 'The technician accepts the job, then starts it on arrival.', Accepted: 'Start the job when the technician arrives on site.', 'In Progress': j.type === 'Renewal' || j.type === 'Installation' ? 'Complete it: refills used, this month\'s rate, free batteries, and whether the customer paid. The bill is raised now.' : 'Complete it: enter what was used and the customer\'s name. Stock is deducted only now.', 'Failed Visit': 'A replacement visit was created automatically on the new date.' }[j.status]}</Next>
    <KV items={[['Scheduled', `${fmtDate(j.date)}${j.date < TODAY && isOpen ? ` · ${diffDays(TODAY, j.date)} days overdue` : ''}`], ['Technician', empName(db, j.employeeId)], ['Priority', j.priority], j.customerId && ['Customer', <a key="k231" onClick={() => open('customer', j.customerId)}>{custName(db, j.customerId)}</a>], loc && ['Location', `${loc.name} · ${loc.address}`], loc && ['Site contact', `${loc.contact || '—'} · ${loc.phone || ''}`], sub && ['Subscription', <a key="k464" onClick={() => open('subscription', sub.id)}>{sub.id} · {prodName(db, sub.fragranceId)}</a>], ['Expected bottles', j.expected], j.actual != null && ['Actual bottles used', j.actual], (j.deviceIds?.length || dev) && ['Devices', <>{(j.deviceIds || [j.deviceId]).map((x) => <a key={x} onClick={() => open('device', x)}>{x} </a>)}</>], j.confirmation && ['Customer confirmation', j.confirmation], j.status === 'Completed' && ['Photos', `${j.photos.before ? 'Before ✓' : 'Before —'} · ${j.photos.after ? 'After ✓' : 'After —'}`], j.failReason && ['Failure reason', j.failReason], j.invoiceId && ['Bill', <a key="k1066" onClick={() => open('invoice', j.invoiceId)}>{j.invoiceId} · {j.payment}</a>], (j.type === 'Renewal' || j.type === 'Installation') && ['Renewal status', `${visitState(j)}${daysLate(j) ? ` · ${daysLate(j)} days late` : ''}`], j.batteries != null && ['Free batteries', j.batteries], ['Notes', j.notes || '—']]} />
    {loc?.instructions && <div className="alert a-amber mt"><Icon n="alert" /><div><b>Customer instructions</b>{loc.instructions}{sub?.instructions ? ` · ${sub.instructions}` : ''}</div></div>}
    {j.status === 'Completed' && <p className="muted sm mt">Stock was deducted on completion. Failed or rescheduled visits never touch inventory.</p>}
    <h4 className="mt">Activity</h4><ul className="timeline">{[...j.log].reverse().map((l, i) => <li key={i}><span className="muted sm">{l.t}</span>{l.msg}</li>)}</ul>
    {m === 'assign' && <FormModal title="Assign technician" initial={{ employeeId: j.employeeId || '' }} onClose={() => setM(null)} fields={[{ k: 'employeeId', label: 'Technician', type: 'select', req: true, options: techs(db).map((e) => ({ value: e.id, label: `${e.name} · ${e.area} · ${db.jobs.filter((x) => x.employeeId === e.id && OPEN_JOB.includes(x.status)).length} open` })) }]} onSave={(v) => upd((x, d) => { const o = x.employeeId; x.employeeId = v.employeeId; if (x.status === 'Scheduled') x.status = 'Assigned'; jlog(x, d, o ? `Reassigned ${empName(d, o)} → ${empName(d, v.employeeId)}` : `Assigned to ${empName(d, v.employeeId)}`); notify(d, 'Service assigned', `${x.id} assigned to ${empName(d, v.employeeId)}`, custName(d, x.customerId), { page: 'service-assignments' }); }, 'Technician assigned')} />}
    {m === 'resched' && <FormModal title="Reschedule" initial={{ date: addDays(j.date < TODAY ? TODAY : j.date, 1) }} onClose={() => setM(null)} fields={[{ k: 'date', label: 'New date', type: 'date', req: true }, { k: 'reason', label: 'Reason', req: true }]} onSave={(v) => upd((x, d) => { jlog(x, d, `Rescheduled ${fmtShort(x.date)} → ${fmtShort(v.date)}: ${v.reason}`); x.date = v.date; x.status = 'Rescheduled'; }, 'Job rescheduled · no stock change')} />}
    {m === 'fail' && <FormModal title="Record failed visit" sub="A reason and a new visit date are required. Inventory is not deducted." ok="Record & reschedule" initial={{ date: addDays(TODAY, 2) }} onClose={() => setM(null)}
      fields={[{ k: 'reason', label: 'Reason', type: 'select', options: ['Premises closed', 'Customer not reachable', 'Access denied by security', 'Customer asked to postpone', 'Device issue on site', 'Other'], req: true }, { k: 'detail', label: 'Details' }, { k: 'date', label: 'Reschedule to', type: 'date', req: true }]}
      onSave={(v) => { const nid = act((d) => { const x = find(d.jobs, id); x.status = 'Failed Visit'; x.failReason = `${v.reason}${v.detail ? ': ' + v.detail : ''}`; jlog(x, d, `Failed visit: ${x.failReason}. Rescheduled to ${fmtDate(v.date)}`); const { id: _, log: __, ...rest } = x; const n = newJob(d, { ...rest, date: v.date, status: x.employeeId ? 'Rescheduled' : 'Scheduled', failReason: '', actual: null, notes: `Rescheduled from failed visit ${x.id}` }); audit(d, 'Failed visit recorded', x.id, x.failReason); return n.id; }, 'Failed visit recorded and rescheduled'); onClose(); open('job', nid); }} />}
    {m === 'complete' && (j.type === 'Renewal' || j.type === 'Installation' ? <CompleteVisit job={j} onClose={() => setM(null)} /> : <CompleteJob j={j} onClose={() => setM(null)} />)}
  </Drawer>;
}
function CompleteJob({ j, onClose }) {
  const { db, act } = useApp(); const sub = find(db.subscriptions, j.subId);
  const needsBottles = j.type === 'Renewal' || j.type === 'Installation';
  const [f, setF] = useState({ actual: needsBottles ? j.expected : 0, productId: sub?.fragranceId || '', before: '', after: '', confirmation: locOf(db, j.customerId, j.locationId)?.contact || '', notes: '' }); const [err, setErr] = useState({});
  const pr = find(db.products, f.productId);
  const save = () => {
    const e = validate(f, { confirmation: { req: true, msg: 'Customer confirmation is required' }, before: { req: needsBottles, msg: 'Upload a before photo' }, after: { req: true, msg: 'Upload an after photo' } });
    if (needsBottles && !(f.actual >= 0)) e.actual = 'Enter bottles used'; if (needsBottles && f.actual > 0 && !f.productId) e.productId = 'Choose the fragrance used'; if (pr && f.actual > pr.stock) e.actual = `Only ${pr.stock} in stock`;
    setErr(e); if (Object.keys(e).length) return;
    act((d) => { const x = find(d.jobs, j.id); completeJob(d, x, { actual: Number(f.actual) || 0, productId: f.productId, confirmation: f.confirmation, photos: { before: f.before || true, after: f.after }, notes: f.notes });
      if (x.type === 'Installation') for (const did of x.deviceIds || []) { const dv = find(d.devices, did); dv.status = 'Installed'; dv.installed = TODAY; dv.maint.push({ date: TODAY, type: 'Installed', notes: `Installed via ${x.id}`, by: x.employeeId, cost: 0 }); }
      if (x.type === 'Maintenance' && x.deviceId) { const dv = find(d.devices, x.deviceId); dv.condition = 'Good'; dv.status = dv.subId ? 'Installed' : 'Available'; dv.maint.push({ date: TODAY, type: 'Repair completed', notes: f.notes || `Completed via ${x.id}`, by: x.employeeId, cost: 0 }); }
      if (x.type === 'Device Recovery' && x.deviceId) { const dv = find(d.devices, x.deviceId); dv.status = 'Returned'; dv.maint.push({ date: TODAY, type: 'Collected', notes: `Collected via ${x.id}`, by: x.employeeId, cost: 0 }); }
    }, needsBottles && f.actual > 0 ? `Job completed · ${f.actual} × ${pr?.name} deducted from stock` : 'Job completed');
    onClose();
  };
  return <Modal open title={`Complete ${j.id}`} sub={j.type} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={save}>Complete job</Btn></>}>
    <div className="grid2">
      {needsBottles && <><Field label="Actual bottles used" req error={err.actual} hint={`Expected ${j.expected}`}><Num value={f.actual} onChange={(v) => setF({ ...f, actual: v })} /></Field>
        <Field label="Fragrance used" req error={err.productId} hint={pr ? `${pr.stock} in stock` : ''}><Select options={db.products.map((p) => ({ value: p.id, label: p.name }))} value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })} /></Field></>}
      {needsBottles && <Field label="Before photo" req error={err.before}><input className="inp" type="file" accept="image/*" capture="environment" onChange={(e) => setF({ ...f, before: e.target.files?.[0]?.name || '' })} /></Field>}
      <Field label="After photo" req error={err.after} span={needsBottles ? undefined : 2}><input className="inp" type="file" accept="image/*" capture="environment" onChange={(e) => setF({ ...f, after: e.target.files?.[0]?.name || '' })} /></Field>
      <div className="span-3"><Btn sm icon="camera" onClick={() => setF({ ...f, before: needsBottles ? 'sample-before.jpg' : f.before, after: 'sample-after.jpg' })}>Use sample photos (demo)</Btn>{(f.before || f.after) && <span className="muted sm"> {[f.before, f.after].filter(Boolean).join(' · ')}</span>}</div>
      <Field label="Customer confirmation (name)" req error={err.confirmation}><Input value={f.confirmation} onChange={(e) => setF({ ...f, confirmation: e.target.value })} /></Field>
      <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </div>
    <p className="muted sm">Photos are stored in Supabase Storage in production; the prototype keeps file names only.</p>
  </Modal>;
}
export function JobForm({ params = {}, onClose }) {
  const { db, act, open } = useApp();
  return <FormModal size="lg" title="New service job" initial={{ type: 'Renewal', date: TODAY, priority: 'Normal', expected: 0, ...params }} onClose={onClose}
    validateFn={(v) => (v.type === 'Maintenance' ? (!v.deviceId ? { deviceId: 'Choose a device' } : {}) : !v.customerId ? { customerId: 'Required' } : !v.locationId ? { locationId: 'Required' } : {})}
    fields={[{ k: 'type', label: 'Job type', type: 'select', options: ['Renewal', 'Installation', 'Maintenance', 'Device Recovery'], req: true }, { k: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Normal', 'High'] },
      { k: 'customerId', label: 'Customer', type: 'select', options: custOpts(db), placeholder: 'None' }, { k: 'locationId', label: 'Location', type: 'select', options: (v) => (find(db.customers, v.customerId)?.locations || []).map((l) => ({ value: l.id, label: l.name })) },
      { k: 'subId', label: 'Subscription', type: 'select', options: (v) => db.subscriptions.filter((s) => s.customerId === v.customerId).map((s) => ({ value: s.id, label: `${s.id} · ${locName(db, s.customerId, s.locationId)}` })) },
      { k: 'deviceId', label: 'Device', type: 'select', options: (v) => db.devices.filter((d) => !v.customerId || d.customerId === v.customerId || !d.customerId).map((d) => ({ value: d.id, label: `${d.id} · ${d.model} · ${d.status}` })) },
      { k: 'date', label: 'Scheduled date', type: 'date', req: true }, { k: 'employeeId', label: 'Technician', type: 'select', options: empOpts(techs(db)) },
      { k: 'expected', label: 'Expected bottles', type: 'number' }, { k: 'notes', label: 'Notes', type: 'textarea', span: 2 }]}
    onSave={(v) => { const id = act((d) => { const s = find(d.subscriptions, v.subId); const j = newJob(d, { ...v, expected: Number(v.expected) || s?.bottles || 0, dueDate: v.date, status: v.employeeId ? 'Assigned' : 'Scheduled' }); audit(d, 'Service job created', j.id, v.type); return j.id; }, 'Job created'); open('job', id); }} />;
}

// ======================= Calendar =======================
export function ServiceCalendar() {
  const { db, open } = useApp(); const [view, setView] = useState('Month'); const [anchor, setAnchor] = useState(TODAY);
  // Phones: start on the Day list, the month grid is too dense to read at 360px
  useEffect(() => { if (window.matchMedia('(max-width: 639.98px)').matches) setView('Day'); }, []); const [emp, setEmp] = useState(''); const [st, setSt] = useState(''); const [cust, setCust] = useState('');
  const jobs = db.jobs.filter((j) => (!emp || (emp === 'none' ? !j.employeeId : j.employeeId === emp)) && (!st || j.status === st) && (!cust || j.customerId === cust));
  const byDay = {}; for (const j of jobs) (byDay[j.date] = byDay[j.date] || []).push(j);
  const shift = (n) => setAnchor(view === 'Month' ? addMonths(monthStart(anchor), n) : addDays(anchor, n * (view === 'Week' ? 7 : 1)));
  const dow = pd(anchor).getUTCDay(); const weekStart = addDays(anchor, -((dow + 6) % 7));
  let days = [];
  if (view === 'Month') { const ms = monthStart(anchor); const s = addDays(ms, -((pd(ms).getUTCDay() + 6) % 7)); for (let i = 0; i < 42; i++) days.push(addDays(s, i)); }
  else if (view === 'Week') for (let i = 0; i < 7; i++) days.push(addDays(weekStart, i)); else days = [anchor];
  const title = view === 'Month' ? monthLabel(monthKey(anchor)) : view === 'Week' ? `${fmtShort(weekStart)} – ${fmtDate(addDays(weekStart, 6))}` : `${weekday(anchor)}, ${fmtDate(anchor)}`;
  const chip = (j) => <button key={j.id} className={'jchip js-' + j.status.replace(/\s/g, '')} onClick={() => open('job', j.id)} title={`${j.id} · ${custName(db, j.customerId)}`}><b>{j.customerId ? custName(db, j.customerId) : j.deviceId}</b><span>{j.type === 'Renewal' ? `${j.expected} btl` : j.type} · {empName(db, j.employeeId).split(' ')[0]}</span></button>;
  return <>
    <PageHead title="Service calendar" sub="Replacement, installation, maintenance and recovery visits."><Btn v="primary" icon="plus" onClick={() => open('job-new', { date: anchor })}>New job</Btn></PageHead>
    <Card pad={false}>
      <div className="dt-bar"><Btn sm v="ghost" icon="left" onClick={() => shift(-1)} aria-label="Previous" /><Btn sm onClick={() => setAnchor(TODAY)}>Today</Btn><Btn sm v="ghost" icon="right" onClick={() => shift(1)} aria-label="Next" /><b className="calt">{title}</b>
        <Seg options={['Day', 'Week', 'Month']} value={view} onChange={setView} />
        <select className="inp inp-sm" value={emp} onChange={(e) => setEmp(e.target.value)} aria-label="Employee"><option value="">All technicians</option><option value="none">Unassigned</option>{techs(db).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
        <select className="inp inp-sm" value={cust} onChange={(e) => setCust(e.target.value)} aria-label="Location"><option value="">All customers</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="inp inp-sm" value={st} onChange={(e) => setSt(e.target.value)} aria-label="Status"><option value="">All statuses</option>{JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {view === 'Day' ? <div className="dayview">{(byDay[anchor] || []).length ? <ul className="list">{byDay[anchor].map((j) => <li key={j.id} className="clickable" onClick={() => open('job', j.id)}><Avatar name={empName(db, j.employeeId)} /><div className="meta"><b>{j.customerId ? custName(db, j.customerId) : j.deviceId} · {j.type}</b><span>{locName(db, j.customerId, j.locationId)} · {empName(db, j.employeeId)} · {j.expected} bottles</span></div><Badge s={j.status} /></li>)}</ul> : <Empty icon="calendar" title="No jobs on this day" />}</div>
        : <div className="scroll"><div className={'cal ' + (view === 'Week' ? 'cal-w' : '')}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="cal-h">{d}</div>)}
          {days.map((d) => { const list = byDay[d] || []; const out = view === 'Month' && d.slice(0, 7) !== anchor.slice(0, 7); return <div key={d} className={'cal-d' + (out ? ' out' : '') + (d === TODAY ? ' today' : '')}><button className="cal-n" onClick={() => { setAnchor(d); setView('Day'); }}>{+d.slice(8)}</button>{list.slice(0, view === 'Week' ? 12 : 3).map(chip)}{list.length > (view === 'Week' ? 12 : 3) && <button className="cal-more" onClick={() => { setAnchor(d); setView('Day'); }}>+{list.length - 3} more</button>}</div>; })}</div></div>}
    </Card>
  </>;
}

// ======================= Job lists =======================
const jobCols = (db) => [{ key: 'id', label: 'Job', render: (r) => <b>{r.id}</b> }, { key: 'cname', label: 'Customer', render: (r) => <>{r.cname}<div className="muted sm">{r.loc}</div></> }, { key: 'date', label: 'Date', render: (r) => <><D d={r.date} />{OPEN_JOB.includes(r.status) && r.date < TODAY && <div className="sm t-red">{diffDays(TODAY, r.date)}d overdue</div>}</> }, { key: 'expected', label: 'Bottles', num: true, render: (r) => r.actual != null ? `${r.actual}/${r.expected}` : r.expected }, { key: 'frag', label: 'Fragrance', hideSm: true }, { key: 'tech', label: 'Technician', render: (r) => r.employeeId ? r.tech : <Badge s="Unassigned" tone="amber" /> }, { key: 'priority', label: 'Priority', hideSm: true }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }];
const jobRows = (db, list) => list.map((j) => ({ ...j, cname: j.customerId ? custName(db, j.customerId) : (j.deviceId || '—'), loc: locName(db, j.customerId, j.locationId), tech: empName(db, j.employeeId), frag: prodName(db, find(db.subscriptions, j.subId)?.fragranceId) }));
export function ReplacementJobs() {
  const { db, act, open, toast } = useApp(); const [tab, setTab] = useState('Open');
  const all = jobRows(db, db.jobs.filter((j) => j.type === 'Renewal'));
  const f = { Open: (j) => OPEN_JOB.includes(j.status), Overdue: (j) => OPEN_JOB.includes(j.status) && j.date < TODAY, Today: (j) => j.date === TODAY, Unassigned: (j) => OPEN_JOB.includes(j.status) && !j.employeeId, Completed: (j) => j.status === 'Completed', Failed: (j) => j.status === 'Failed Visit', All: () => true };
  const gen = () => { const n = act((d) => { const made = generateServiceJobs(d, addDays(TODAY, 30)); if (made.length) audit(d, 'Service jobs generated', 'Scheduler', `${made.length} jobs up to ${addDays(TODAY, 30)}`); return made.length; }); toast(n ? `${n} replacement job(s) generated from subscription schedules` : 'All jobs for the next 30 days already exist (no duplicates created)'); };
  return <>
    <PageHead title="Replacement jobs" sub="Generated from each subscription's own replacement interval: monthly, every 45 days, every 2 months or custom."><Btn icon="refresh" onClick={gen}>Generate next 30 days</Btn><Btn v="primary" icon="plus" onClick={() => open('job-new')}>New job</Btn></PageHead>
    <Tabs value={tab} onChange={setTab} tabs={Object.keys(f).map((k) => ({ key: k, label: k, count: all.filter(f[k]).length }))} />
    <Card pad={false}><DataTable rows={all.filter(f[tab])} onRow={(r) => open('job', r.id)} searchKeys={['id', 'cname', 'loc', 'tech']} initialSort={{ key: 'date', dir: tab === 'Completed' ? 'desc' : 'asc' }} filters={[{ key: 'tech', label: 'Technician', options: [...new Set(all.map((r) => r.tech))] }]} columns={jobCols(db)} /></Card>
  </>;
}
export function ServiceAssignments() {
  const { db, act, open } = useApp(); const [date, setDate] = useState('');
  const openJobs = db.jobs.filter((j) => OPEN_JOB.includes(j.status) && (!date || j.date === date));
  const cols = [{ id: '', name: 'Unassigned', area: 'Needs a technician' }, ...techs(db)];
  const reassign = (jid, eid) => act((d) => { const x = find(d.jobs, jid); x.employeeId = eid || null; x.status = eid ? (x.status === 'Scheduled' ? 'Assigned' : x.status) : 'Scheduled'; jlog(x, d, eid ? `Assigned to ${empName(d, eid)}` : 'Unassigned'); }, eid ? `Assigned to ${empName(db, eid)}` : 'Unassigned');
  return <>
    <PageHead title="Service assignments" sub="Balance open jobs across technicians. Change the dropdown to reassign."><Field label="Date"><DateIn value={date} onChange={(e) => setDate(e.target.value)} /></Field>{date && <Btn v="ghost" onClick={() => setDate('')}>All dates</Btn>}</PageHead>
    <div className="kanban">{cols.map((e) => { const list = openJobs.filter((j) => (j.employeeId || '') === e.id).sort((a, b) => a.date.localeCompare(b.date)); return <div className="kcol" key={e.id || 'u'}><div className="kcol-h"><b>{e.name}</b><span className="muted sm">{list.length}</span></div><span className="muted sm">{e.area}</span>
      {list.map((j) => <div className="kcard" key={j.id}><button className="linkbtn" onClick={() => open('job', j.id)}><b>{j.customerId ? custName(db, j.customerId) : j.deviceId}</b></button><span className="muted sm">{j.type} · {fmtShort(j.date)}{j.date < TODAY ? ' · overdue' : ''}</span><select className="inp inp-sm" value={j.employeeId || ''} onChange={(ev) => reassign(j.id, ev.target.value)} aria-label="Assign"><option value="">Unassigned</option>{techs(db).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>)}
      {!list.length && <span className="muted sm kempty">No open jobs</span>}</div>; })}</div>
  </>;
}
export function ServiceHistory() {
  const { db, open } = useApp();
  const rows = jobRows(db, db.jobs.filter((j) => ['Completed', 'Failed Visit', 'Cancelled'].includes(j.status)));
  return <>
    <PageHead title="Service history" sub="Completed, failed and cancelled visits. Only completed visits consumed stock." />
    <div className="kpis"><Kpi label="Completed" value={rows.filter((r) => r.status === 'Completed').length} tone="teal" /><Kpi label="Bottles used" value={sum(rows, (r) => (r.status === 'Completed' ? r.actual || 0 : 0))} /><Kpi label="Failed visits" value={rows.filter((r) => r.status === 'Failed Visit').length} tone="red" /><Kpi label="Cancelled" value={rows.filter((r) => r.status === 'Cancelled').length} /></div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('job', r.id)} searchKeys={['id', 'cname', 'tech', 'failReason']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'status', label: 'Status', options: ['Completed', 'Failed Visit', 'Cancelled'] }, { key: 'type', label: 'Type', options: ['Renewal', 'Installation', 'Maintenance', 'Device Recovery'] }]}
      columns={[...jobCols(db).slice(0, 3), { key: 'type', label: 'Type' }, ...jobCols(db).slice(3, 4), { key: 'tech', label: 'Technician' }, { key: 'outcome', label: 'Outcome', render: (r) => r.failReason || r.confirmation || '—', hideSm: true }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
  </>;
}
function JobListPage({ type, title, sub, extra }) {
  const { db, open } = useApp(); const rows = jobRows(db, db.jobs.filter((j) => j.type === type));
  return <>
    <PageHead title={title} sub={sub}><Btn v="primary" icon="plus" onClick={() => open(type === 'Installation' ? 'sub-new' : 'job-new', type === 'Installation' ? {} : { type })}>{type === 'Installation' ? 'New subscription & installation' : `New ${type.toLowerCase()} job`}</Btn></PageHead>
    <div className="kpis"><Kpi label="Open" value={rows.filter((r) => OPEN_JOB.includes(r.status)).length} /><Kpi label="Completed" value={rows.filter((r) => r.status === 'Completed').length} tone="teal" /><Kpi label="Overdue" value={rows.filter((r) => OPEN_JOB.includes(r.status) && r.date < TODAY).length} tone="red" /></div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('job', r.id)} searchKeys={['id', 'cname', 'tech', 'notes', 'deviceId']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'status', label: 'Status', options: JOB_STATUSES }]}
      columns={[{ key: 'id', label: 'Job', render: (r) => <b>{r.id}</b> }, { key: 'cname', label: 'Customer / device', render: (r) => <>{r.cname}<div className="muted sm">{r.loc !== '—' ? r.loc : ''}</div></> }, { key: 'dev', label: 'Devices', render: (r) => (r.deviceIds || (r.deviceId ? [r.deviceId] : [])).join(', ') || '—' }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'tech', label: 'Technician' }, { key: 'notes', label: 'Notes', hideSm: true }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
    {extra}
  </>;
}
export const Installations = () => <JobListPage type="Installation" title="Installations" sub="Scheduled from new subscriptions. Completing one marks its devices installed and records the first fill." />;
export function Maintenance() {
  const { db, open } = useApp(); const logs = db.devices.flatMap((d) => d.maint.map((m, i) => ({ ...m, id: d.id + i, device: d.id, model: d.model, cname: d.customerId ? custName(db, d.customerId) : 'Store' })));
  return <JobListPage type="Maintenance" title="Maintenance" sub="Repairs and preventive maintenance. Reports of damage create a maintenance job." extra={<Card title="Device maintenance log" pad={false}><DataTable rows={logs} onRow={(r) => open('device', r.device)} searchKeys={['device', 'notes', 'cname', 'type']} initialSort={{ key: 'date', dir: 'desc' }} columns={[{ key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'device', label: 'Device', render: (r) => <b>{r.device}</b> }, { key: 'cname', label: 'Where' }, { key: 'type', label: 'Type' }, { key: 'notes', label: 'Notes' }, { key: 'by', label: 'By', render: (r) => empName(db, r.by) }]} /></Card>} />;
}
export function DeviceReturns() {
  const { db, open } = useApp(); const ret = db.devices.filter((d) => d.status === 'Returned');
  return <JobListPage type="Device Recovery" title="Device returns" sub="Recovery jobs are created on cancellation only for company-owned and deposit devices." extra={<Card title="Collected, awaiting inspection" pad={false}>{ret.length ? <DataTable rows={ret} onRow={(r) => open('device', r.id)} hideSearch columns={[{ key: 'id', label: 'Device', render: (r) => <b>{r.id}</b> }, { key: 'model', label: 'Model' }, { key: 'ownership', label: 'Ownership' }, { key: 'condition', label: 'Condition' }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /> : <Empty icon="undo" title="No devices awaiting inspection" sub="Collected devices appear here until returned to inventory." />}</Card>} />;
}

// ======================= Devices =======================
export function DeviceForm({ params = {}, onClose }) {
  const { db, act, open } = useApp();
  return <FormModal size="lg" title="Register device" initial={{ model: db.settings.device.models[0], brand: 'Scentech', purchased: TODAY, cost: 6500, ownership: 'Company-owned (free placement)', condition: 'New' }} onClose={onClose}
    fields={[{ k: 'serial', label: 'Serial number', req: true }, { k: 'name', label: 'Device name' }, { k: 'model', label: 'Model', type: 'select', options: db.settings.device.models, req: true }, { k: 'brand', label: 'Brand', req: true }, { k: 'purchased', label: 'Purchase date', type: 'date', req: true }, { k: 'cost', label: 'Purchase cost (₹)', type: 'number', min: 0 }, { k: 'warranty', label: 'Warranty expiry', type: 'date' }, { k: 'ownership', label: 'Default ownership', type: 'select', options: OWNERSHIP }]}
    validateFn={(v) => (db.devices.some((d) => d.serial === v.serial) ? { serial: 'Serial already registered' } : {})}
    onSave={(v) => { const id = act((d) => { const id = uid('DEV-', d.devices, 3); d.devices.push({ ...v, id, name: v.name || v.model, cost: +v.cost || 0, warranty: v.warranty || addMonths(v.purchased, 24), customerId: null, locationId: null, subId: null, installed: null, status: 'Available', technician: null, deposit: 0, maint: [{ date: TODAY, type: 'Registered', notes: 'Added to inventory', by: d.session.userId, cost: 0 }] }); audit(d, 'Device registered', id, v.serial); return id; }, 'Device registered'); open('device', id); }} />;
}
export function DeviceDrawer({ id, onClose }) {
  const { db, act, open } = useApp(); const d0 = find(db.devices, id); const [m, setM] = useState(null);
  if (!d0) return null;
  const upd = (type, fn, msg) => act((d) => { const x = find(d.devices, id); const note = fn(x, d); x.maint.push({ date: TODAY, type, notes: note, by: d.session.userId, cost: 0 }); audit(d, `Device ${type.toLowerCase()}`, id, note); }, msg);
  const st = d0.status;
  return <Drawer open onClose={onClose} title={d0.id} badge={<Badge s={st} />} sub={`${d0.model} · ${d0.brand} · SN ${d0.serial}`} footer={<div className="row wrap gap">
    {['Available', 'Returned'].includes(st) && <Btn v={st === 'Available' ? 'primary' : 'default'} icon="user" onClick={() => setM('assign')}>Assign</Btn>}
    {st === 'Reserved' && <Btn v="primary" icon="tool" onClick={() => upd('Installed', (x) => { x.status = 'Installed'; x.installed = TODAY; return `Installed at ${locName(db, x.customerId, x.locationId)}`; }, 'Device installed')}>Mark installed</Btn>}
    {['Installed', 'Available', 'Reserved'].includes(st) && <Btn icon="alert" onClick={() => setM('damage')}>Report damage</Btn>}
    <Menu items={[{ label: 'Record maintenance', icon: 'wrench', onClick: () => setM('maint') }, st === 'Installed' && { label: 'Transfer to another location', icon: 'shuffle', onClick: () => setM('transfer') }, st === 'Installed' && { label: 'Collect device', icon: 'undo', onClick: () => upd('Collected', (x) => { x.status = 'Returned'; return `Collected from ${custName(db, x.customerId)}`; }, 'Device collected') }, ['Returned', 'Under Maintenance', 'Damaged', 'Reserved'].includes(st) && { label: 'Return to inventory', icon: 'package', onClick: () => upd('Returned to inventory', (x) => { const from = custName(db, x.customerId); Object.assign(x, { status: 'Available', customerId: null, locationId: null, subId: null, installed: null, condition: x.condition === 'New' ? 'New' : 'Good' }); return `Back in store (from ${from})`; }, 'Returned to inventory') }, { label: 'Change ownership type', icon: 'shield', onClick: () => setM('own') }, st !== 'Retired' && '-', st !== 'Retired' && { label: 'Retire device', icon: 'ban', danger: true, onClick: () => upd('Retired', (x) => { x.status = 'Retired'; x.customerId = null; x.locationId = null; x.subId = null; return 'Retired from service'; }, 'Device retired') }]} />
  </div>}>
    <KV items={[['Ownership', d0.ownership], d0.deposit ? ['Deposit held', inr(d0.deposit)] : null, ['Assigned customer', d0.customerId ? <a onClick={() => open('customer', d0.customerId)}>{custName(db, d0.customerId)}</a> : 'In store'], ['Location', locName(db, d0.customerId, d0.locationId)], ['Subscription', d0.subId ? <a onClick={() => open('subscription', d0.subId)}>{d0.subId}</a> : '—'], ['Installed', fmtDate(d0.installed)], ['Condition', d0.condition], ['Technician', empName(db, d0.technician)], ['Purchased', `${fmtDate(d0.purchased)} · ${inr(d0.cost)}`], ['Warranty until', `${fmtDate(d0.warranty)}${d0.warranty < TODAY ? ' (expired)' : ''}`]]} />
    <h4 className="mt">Maintenance & movement history</h4><ul className="timeline">{[...d0.maint].reverse().map((x, i) => <li key={i}><span className="muted sm">{x.date} · {x.type} · {empName(db, x.by)}</span>{x.notes}{x.cost ? ` · ${inr(x.cost)}` : ''}</li>)}</ul>
    {m === 'assign' && <FormModal title={`Assign ${id}`} initial={{ ownership: d0.ownership }} onClose={() => setM(null)} fields={[{ k: 'customerId', label: 'Customer', type: 'select', options: custOpts(db), req: true }, { k: 'locationId', label: 'Location', type: 'select', req: true, options: (v) => (find(db.customers, v.customerId)?.locations || []).map((l) => ({ value: l.id, label: l.name })) }, { k: 'subId', label: 'Subscription', type: 'select', options: (v) => db.subscriptions.filter((s) => s.customerId === v.customerId && !['Cancelled', 'Expired'].includes(s.status)).map((s) => ({ value: s.id, label: s.id })) }, { k: 'ownership', label: 'Ownership type', type: 'select', options: OWNERSHIP, req: true }, { k: 'technician', label: 'Technician', type: 'select', options: empOpts(techs(db)) }]} onSave={(v) => upd('Assigned', (x) => { Object.assign(x, { ...v, status: 'Reserved' }); return `Reserved for ${custName(db, v.customerId)} · ${v.ownership}`; }, 'Device assigned (reserved until installed)')} />}
    {m === 'transfer' && <FormModal title={`Transfer ${id}`} initial={{ customerId: d0.customerId }} onClose={() => setM(null)} fields={[{ k: 'customerId', label: 'Customer', type: 'select', options: custOpts(db), req: true }, { k: 'locationId', label: 'New location', type: 'select', req: true, options: (v) => (find(db.customers, v.customerId)?.locations || []).map((l) => ({ value: l.id, label: l.name })) }]} onSave={(v) => upd('Transferred', (x) => { const o = locName(db, x.customerId, x.locationId); x.customerId = v.customerId; x.locationId = v.locationId; return `${o} → ${locName(db, v.customerId, v.locationId)}`; }, 'Device transferred')} />}
    {m === 'maint' && <FormModal title="Record maintenance" initial={{ type: 'Preventive', cost: 0 }} onClose={() => setM(null)} fields={[{ k: 'type', label: 'Type', type: 'select', options: ['Preventive', 'Cleaning', 'Repair', 'Part replaced', 'Inspection'], req: true }, { k: 'cost', label: 'Cost (₹)', type: 'number' }, { k: 'notes', label: 'Work done', type: 'textarea', span: 2, req: true }]} onSave={(v) => act((d) => { const x = find(d.devices, id); x.maint.push({ date: TODAY, type: v.type, notes: v.notes, by: d.session.userId, cost: +v.cost || 0 }); }, 'Maintenance recorded')} />}
    {m === 'own' && <FormModal title="Ownership type" initial={{ ownership: d0.ownership, deposit: d0.deposit }} onClose={() => setM(null)} fields={[{ k: 'ownership', label: 'Ownership', type: 'select', options: OWNERSHIP, req: true }, { k: 'deposit', label: 'Deposit held (₹)', type: 'number', show: (v) => v.ownership === 'Deposit-based placement' }]} onSave={(v) => upd('Ownership changed', (x) => { const o = x.ownership; x.ownership = v.ownership; x.deposit = +v.deposit || 0; return `${o} → ${v.ownership}`; }, 'Ownership updated')} />}
    {m === 'damage' && <FormModal title={`Report damage · ${id}`} sub="Creates a maintenance job and marks the device damaged." ok="Report & create job" initial={{ date: addDays(TODAY, 1), employeeId: d0.technician || '' }} onClose={() => setM(null)} fields={[{ k: 'issue', label: 'What is wrong?', req: true, span: 2 }, { k: 'date', label: 'Maintenance date', type: 'date', req: true }, { k: 'employeeId', label: 'Assign technician', type: 'select', options: empOpts(techs(db)) }]}
      onSave={(v) => { const jid = act((d) => { const x = find(d.devices, id); x.status = 'Damaged'; x.condition = v.issue; x.maint.push({ date: TODAY, type: 'Damage report', notes: v.issue, by: d.session.userId, cost: 0 }); const j = newJob(d, { type: 'Maintenance', customerId: x.customerId, locationId: x.locationId, subId: x.subId, deviceId: id, date: v.date, dueDate: v.date, expected: 0, employeeId: v.employeeId || null, status: v.employeeId ? 'Assigned' : 'Scheduled', priority: 'High', notes: `Repair: ${v.issue}` }); audit(d, 'Device damage reported', id, v.issue); return j.id; }, 'Damage reported · maintenance job created'); open('job', jid); }} />}
  </Drawer>;
}
export function Devices() {
  const { db, open } = useApp();
  const rows = db.devices.map((d) => ({ ...d, cname: d.customerId ? custName(db, d.customerId) : 'In store', loc: locName(db, d.customerId, d.locationId) }));
  const own = (k) => rows.filter((r) => r.ownership === k).length;
  return <>
    <PageHead title="Device inventory" sub="Ownership varies per customer; it decides whether a device is recovered on cancellation."><Btn v="primary" icon="plus" onClick={() => open('device-new')}>Register device</Btn></PageHead>
    <div className="kpis">{['Installed', 'Available', 'Reserved', 'Under Maintenance', 'Damaged'].map((s) => <Kpi key={s} label={s} value={rows.filter((r) => r.status === s).length} tone={s === 'Damaged' && rows.some((r) => r.status === s) ? 'red' : undefined} />)}<Kpi label="Company-owned" value={own('Company-owned (free placement)') + own('Company-owned (paid rental)')} sub={`${own('Customer-owned')} customer-owned · ${own('Deposit-based placement')} deposit`} /></div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('device', r.id)} searchKeys={['id', 'serial', 'model', 'cname', 'loc']} filters={[{ key: 'status', label: 'Status', options: DEVICE_STATUSES }, { key: 'ownership', label: 'Ownership', options: OWNERSHIP }, { key: 'model', label: 'Model', options: db.settings.device.models }]}
      columns={[{ key: 'id', label: 'Device', render: (r) => <><b>{r.id}</b><div className="muted sm">SN {r.serial}</div></> }, { key: 'model', label: 'Model', hideSm: true }, { key: 'cname', label: 'Assigned to', render: (r) => <>{r.cname}<div className="muted sm">{r.loc !== '—' ? r.loc : ''}</div></> }, { key: 'ownership', label: 'Ownership', hideSm: true }, { key: 'warranty', label: 'Warranty', render: (r) => <D d={r.warranty} />, hideSm: true }, { key: 'condition', label: 'Condition', hideSm: true }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
  </>;
}

export const OVERLAYS = { job: JobDrawer, device: DeviceDrawer };
export const MODALS = { 'job-new': JobForm, 'device-new': DeviceForm };
export const PAGES = { 'service-calendar': ServiceCalendar, 'replacement-jobs': ReplacementJobs, 'service-assignments': ServiceAssignments, 'service-history': ServiceHistory, devices: Devices, installations: Installations, maintenance: Maintenance, 'device-returns': DeviceReturns };
