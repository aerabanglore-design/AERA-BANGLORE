'use client';
import React, { useState, useMemo } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Drawer, Field, Input, Num, DateIn, Select, Textarea, Tabs, Seg, KV, Empty, D, Icon, Menu, Toggle, FormModal, Check, validate , Next } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addDays, addMonths, diffDays, sum, uid, round2 } from '@/lib/domain/util';
import { find, audit, notify, cancelSubscription, intervalLabel, nextByInterval, generateServiceJobs, newJob, FREQ_MONTHS, RECOVERY_OWNERSHIP, OPEN_JOB } from '@/lib/domain/engine';
import { custName, empName, locName, prodName, planName, techs, empOpts, custOpts, OWNERSHIP, SUB_STATUSES, firstOf } from '@/lib/domain/lookups';
import { mrrOf } from '@/lib/domain/engine';
import { ensureRenewalJobs } from '@/lib/domain/renewals';
import { customerOutstanding } from '@/lib/domain/engine';

const nextOnDay = (day) => { let d = TODAY.slice(0, 8) + String(Math.min(day, 28)).padStart(2, '0'); if (d < TODAY) d = addMonths(d, 1); return d; };
const hist = (s, d, action, detail) => s.history.push({ t: TODAY, action, detail, by: find(d.employees, d.session.userId)?.name || 'System' });

// ======================= Create subscription (site contract) =======================
export function SubscriptionForm({ params = {}, onClose }) {
  const { db, act, open } = useApp(); const q = params.quotationId ? find(db.quotations, params.quotationId) : null;
  const cid0 = params.customerId || q?.customerId || '';
  const [f, setF] = useState(() => ({ customerId: cid0, locationId: q?.locationId || find(db.customers, cid0)?.locations[0]?.id || '', fragranceId: q?.fragranceId || firstOf(db, 'Refill'), bottles: q?.devices || 1, rate: q ? Math.round(q.monthly / Math.max(1, q.devices || 1)) : 750,
    batteries: q?.devices || 1, batteryId: firstOf(db, 'Battery'), devices: q?.devices || 1, machineId: firstOf(db, 'Machine'), machineMode: 'Free', machinePrice: 3500, rental: 0, install: q?.install || 0, scheduleInstall: true, installDate: addDays(TODAY, 2), firstRenewal: addMonths(TODAY, 1), end: '', employeeId: '', instructions: '', deviceIds: [] }));
  const [err, setErr] = useState({}); const set = (k, v) => setF((p) => ({ ...p, [k]: v })); const c = find(db.customers, f.customerId);
  const mac = find(db.products, f.machineId);
  const monthly = (f.devices || 0) * (f.rate || 0);
  const save = () => {
    const e = validate(f, { customerId: { req: true }, locationId: { req: true }, fragranceId: { req: true }, rate: { req: true, min: 1 }, devices: { req: true, min: 1 } });
    if (f.machineMode === 'Sold' && !(f.machinePrice > 0)) e.machinePrice = 'Enter the machine price'; if (f.scheduleInstall && mac && f.devices > mac.stock) e.devices = `Only ${mac.stock} ${mac.name} in stock`; if (f.scheduleInstall && !f.installDate) e.installDate = 'Required';
    setErr(e); if (Object.keys(e).length) return;
    const id = act((d) => {
      const id = uid('SUB-', d.subscriptions, 3); const day = f.scheduleInstall ? f.installDate : f.firstRenewal;
      const tech = f.employeeId || c.locations.find((l) => l.id === f.locationId)?.technician || null;
      const s = { id, customerId: f.customerId, locationId: f.locationId, planId: 'PL07', fragranceId: f.fragranceId, start: day, end: f.end || null, billFreq: 'Monthly', rate: +f.rate, rateHistory: [], amount: +f.devices * +f.rate, rental: 0, maintenance: 0, extraBottles: 0, extraBottleRate: 0, discount: 0, oneTime: [],
        machine: { mode: f.machineMode, price: f.machineMode === 'Sold' ? +f.machinePrice : 0 }, machineId: f.machineId, setup: { original: 0, discount: 0, final: 0, billed: true, mode: 'Waived' }, install: { original: +f.install || 0, final: +f.install || 0, billed: false },
        billingDay: +day.slice(8, 10), nextBill: null, replaceEvery: { n: 1, unit: 'months' }, nextReplace: f.scheduleInstall ? null : f.firstRenewal, devices: +f.devices, bottles: +f.devices, batteries: +f.batteries || 0, batteryId: f.batteryId,
        status: f.scheduleInstall ? 'Pending Installation' : 'Active', employeeId: tech, instructions: f.instructions, billingGroup: '', lastReplace: null, history: [] };
      hist(s, d, 'Created', `${f.devices} machine(s) = ${f.devices} refill(s) @ ₹${f.rate} monthly · machine ${f.machineMode === 'Sold' ? 'charged ₹' + f.machinePrice + ' each' : 'free'} · ${f.batteries} free batteries per visit`);
      d.subscriptions.push(s);
      if (f.scheduleInstall) { const j = newJob(d, { type: 'Installation', customerId: f.customerId, locationId: f.locationId, subId: id, date: f.installDate, dueDate: f.installDate, expected: s.bottles, employeeId: tech, status: tech ? 'Assigned' : 'Scheduled', priority: 'High', notes: `Install ${f.devices} × ${mac?.name || 'machine'} · ${f.machineMode === 'Sold' ? 'charged' : 'free'}` }); hist(s, d, 'Installation scheduled', `${j.id} on ${fmtDate(f.installDate)}; renewals will fall on day ${+f.installDate.slice(8, 10)} each month`); }
      if (q) { const x = find(d.quotations, q.id); x.status = 'Converted'; x.subId = id; x.customerId = f.customerId; x.history.push({ t: TODAY, msg: `Converted to ${id}` }); }
      audit(d, 'Subscription created', id, custName(d, f.customerId)); return id;
    }, f.scheduleInstall ? 'Site added · installation job scheduled' : 'Site added · monthly renewals scheduled'); onClose(); open('subscription', id);
  };
  const F = (k, label, el, o = {}) => <Field label={label} req={o.req} error={err[k]} hint={o.hint} span={o.span}>{el}</Field>;
  return <Modal open size="xl" title={q ? `Convert ${q.number} to a site` : 'New site / subscription'} sub="One machine set-up at one location, refilled every month on its installation day." onClose={onClose} footer={<><span className="grow muted sm">Monthly renewal ≈ <b>{inr(monthly)}</b> + GST · machine {f.machineMode.toLowerCase()} · {f.batteries} free batteries/visit</span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={save}>Create</Btn></>}>
    <div className="grid3">
      {F('customerId', 'Customer', <Select placeholder="Select…" options={custOpts(db)} value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value, locationId: find(db.customers, e.target.value)?.locations[0]?.id || '' })} />, { req: true })}
      {F('locationId', 'Location', <Select placeholder="Select…" options={(c?.locations || []).map((l) => ({ value: l.id, label: l.name }))} value={f.locationId} onChange={(e) => set('locationId', e.target.value)} />, { req: true })}
      {F('employeeId', 'Staff for this site', <Select placeholder="Location’s default" options={empOpts(techs(db))} value={f.employeeId} onChange={(e) => set('employeeId', e.target.value)} />)}
    </div>
    <h4 className="mt">Machines (given once at installation)</h4>
    <div className="grid3">
      {F('machineId', 'Machine', <Select options={db.products.filter((p) => p.type === 'Machine').map((p) => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))} value={f.machineId} onChange={(e) => set('machineId', e.target.value)} />)}
      {F('devices', 'Number of machines', <Num value={f.devices} onChange={(v) => setF((p) => ({ ...p, devices: v, bottles: v, batteries: v }))} />, { req: true, hint: 'One refill per machine every month' })}
      {F('machineMode', 'Machine price', <Seg options={[{ value: 'Free', label: 'Free' }, { value: 'Sold', label: 'Charged' }]} value={f.machineMode} onChange={(v) => set('machineMode', v)} />, { hint: f.machineMode === 'Free' ? 'Not billed' : 'Billed once on the installation bill' })}
      {f.machineMode === 'Sold' && F('machinePrice', 'Price per machine (₹)', <Num value={f.machinePrice} onChange={(v) => set('machinePrice', v)} />, { req: true })}
    </div>
    <h4 className="mt">Monthly refill</h4>
    <div className="grid3">
      {F('fragranceId', 'Fragrance', <Select options={db.products.filter((p) => (p.type || 'Refill') === 'Refill').map((p) => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))} value={f.fragranceId} onChange={(e) => set('fragranceId', e.target.value)} />, { req: true })}
      {F('rate', 'Rate per refill (₹)', <Num value={f.rate} onChange={(v) => set('rate', v)} />, { req: true, hint: `${f.devices || 0} machine(s) = ${f.devices || 0} refill(s) per visit → ${inr((f.devices || 0) * (f.rate || 0))}/month` })}
      {F('batteries', 'Free batteries per visit', <Num value={f.batteries} onChange={(v) => set('batteries', v)} />, { hint: 'Usually one per machine' })}
      {F('batteryId', 'Battery type', <Select options={db.products.filter((p) => p.type === 'Battery').map((p) => ({ value: p.id, label: p.name }))} value={f.batteryId} onChange={(e) => set('batteryId', e.target.value)} />)}
      {F('end', 'Contract end (optional)', <DateIn value={f.end} onChange={(e) => set('end', e.target.value)} />)}
    </div>
    <h4 className="mt">Installation & renewal day</h4>
    <div className="grid3">
      {F('scheduleInstall', 'New installation?', <Toggle checked={f.scheduleInstall} onChange={(v) => set('scheduleInstall', v)} label="Schedule an installation job" />)}
      {f.scheduleInstall ? F('installDate', 'Installation date', <DateIn value={f.installDate} onChange={(e) => set('installDate', e.target.value)} />, { req: true, hint: `Renewals will be due on day ${+(f.installDate || '0000-00-01').slice(8, 10)} every month` }) : F('firstRenewal', 'First renewal date', <DateIn value={f.firstRenewal} onChange={(e) => set('firstRenewal', e.target.value)} />, { hint: 'For a machine already installed' })}
      {f.scheduleInstall && F('install', 'Installation charge (₹, optional)', <Num value={f.install} onChange={(v) => set('install', v)} />)}
    </div>
    {F('instructions', 'Special instructions', <Textarea value={f.instructions} onChange={(e) => set('instructions', e.target.value)} />)}
  </Modal>;
}

// ======================= Subscription drawer =======================
export function SubscriptionDrawer({ id, onClose }) {
  const { db, act, open, confirm, can } = useApp(); const s = find(db.subscriptions, id); const [m, setM] = useState(null); const [tab, setTab] = useState('Overview'); const [cancelRes, setCancelRes] = useState(null);
  if (!s) return null;
  const c = find(db.customers, s.customerId); const devs = db.devices.filter((d) => d.subId === id); const jobs = db.jobs.filter((j) => j.subId === id); const invs = db.invoices.filter((i) => i.subPeriods.some((p) => p.subId === id));
  const edit = can('subscriptions', 'full');
  const change = (action, fn, msg) => act((d) => { const x = find(d.subscriptions, id); const detail = fn(x, d); hist(x, d, action, detail); audit(d, `Subscription ${action.toLowerCase()}`, id, detail); }, msg || `${action} saved`);
  const activate = () => change('Activated', (x) => { x.status = 'Active'; x.nextBill = x.nextBill || (x.plannedFirstBill && x.plannedFirstBill >= TODAY ? x.plannedFirstBill : TODAY); x.nextReplace = x.nextReplace || x.plannedFirstReplace || nextByInterval(TODAY, x.replaceEvery); return `Billing from ${fmtDate(x.nextBill)}, replacement from ${fmtDate(x.nextReplace)}`; });
  const pause = () => change('Paused', (x, d) => { x.status = 'Paused'; for (const j of d.jobs) if (j.subId === id && j.type === 'Renewal' && OPEN_JOB.includes(j.status)) { j.status = 'Cancelled'; j.log.push({ t: TODAY, msg: 'Cancelled: site paused' }); } return 'No renewals while paused'; });
  const resume = () => change('Resumed', (x) => { x.status = 'Active'; x.nextReplace = nextOnDay(x.billingDay); return `Next renewal ${fmtDate(x.nextReplace)}; paused months are not billed`; });
  const suspend = () => change('Suspended', (x) => { x.status = 'Suspended'; return 'Suspended (e.g. non-payment)'; });
  const doCancel = (v) => { const res = act((d) => cancelSubscription(d, find(d.subscriptions, id), v.reason + (v.note ? ` · ${v.note}` : ''), { prorate: v.prorate }), 'Subscription cancelled'); setCancelRes(res); };
  const genJobs = () => { act((d) => ensureRenewalJobs(d, addDays(TODAY, 31)), 'Renewal job ready'); open('page', 'renewals'); };
  const st = s.status;
  return <Drawer open wide onClose={onClose} title={s.id} badge={<Badge s={st} />} sub={`${c.name} · ${locName(db, s.customerId, s.locationId)} · machines ${s.machine?.mode === 'Sold' ? 'charged' : 'free'} · ${s.devices} machine(s) @ ${inr(s.rate || 0)}/refill`}
    footer={edit && <div className="row wrap gap">
      {['Draft', 'Pending Approval'].includes(st) && <Btn v="primary" icon="check" onClick={activate}>Activate</Btn>}
      {st === 'Active' && <Btn icon="pause" onClick={pause}>Pause</Btn>}
      {['Paused', 'Suspended'].includes(st) && <Btn v="primary" icon="play" onClick={resume}>Resume</Btn>}
      {['Active', 'Paused', 'Expired'].includes(st) && <Btn icon="refresh" onClick={() => setM('renew')}>Renew</Btn>}
      {!['Cancelled', 'Expired'].includes(st) && <Menu label="Change" btn={<Btn icon="edit">Change…</Btn>} items={[{ label: 'Change refill rate', icon: 'wallet', onClick: () => setM('rate') }, { label: 'Change machines / batteries', icon: 'package', onClick: () => setM('qty') }, { label: 'Change fragrance', icon: 'flask', onClick: () => setM('frag') }, { label: 'Change renewal day', icon: 'calendar', onClick: () => setM('rep') }, { label: 'Edit instructions / staff', icon: 'edit', onClick: () => setM('misc') }]} />}
      <Menu items={[st === 'Active' && { label: 'Create this month’s renewal job', icon: 'droplet', onClick: genJobs }, st === 'Active' && { label: 'Suspend', icon: 'ban', onClick: suspend }, { label: 'Open customer', icon: 'user', onClick: () => open('customer', s.customerId) }, !['Cancelled', 'Expired'].includes(st) && '-', !['Cancelled', 'Expired'].includes(st) && { label: 'Cancel subscription', icon: 'ban', danger: true, onClick: () => setM('cancel') }]} />
    </div>}>
    {(() => { const pend = jobs.filter((j) => j.type === 'Renewal' && OPEN_JOB.includes(j.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]; const nxt = pend?.dueDate || s.nextReplace; const late = pend && pend.dueDate < TODAY ? diffDays(TODAY, pend.dueDate) : 0; return <div className="kpis kpis-sm"><Kpi label="Rate per refill" value={s.rate ? inr(s.rate) : 'Not set'} tone={s.rate ? undefined : 'red'} sub={`${s.devices} machine(s) × rate = ${inr(s.devices * (s.rate || 0))}/month`} /><Kpi label="Next renewal" value={nxt ? fmtShort(nxt) : '—'} sub={late ? `${late} days overdue` : `day ${s.billingDay} each month`} tone={late ? 'red' : undefined} /><Kpi label="Machines" value={s.devices} sub={s.machine?.mode === 'Sold' ? `charged ${inr(s.machine.price)} each` : 'given free'} /><Kpi label="Customer owes" value={inr(customerOutstanding(db, s.customerId))} tone={customerOutstanding(db, s.customerId) ? 'red' : undefined} /></div>; })()}
    <Next>{st === 'Pending Installation' ? 'Complete the installation job: the first bill is raised and monthly renewals start from that day.' : st === 'Active' ? `Renewal is due on day ${s.billingDay} every month. Late visits show as overdue on the Renewals page; complete the visit to raise the bill.` : ['Paused', 'Suspended'].includes(st) ? 'Resume to restart monthly renewals.' : st === 'Expired' ? 'Renew to restart this contract.' : null}</Next>
    <Tabs small value={tab} onChange={setTab} tabs={['Overview', { key: 'Jobs', label: `Service jobs (${jobs.length})` }, { key: 'Invoices', label: `Invoices (${invs.length})` }, 'Change history']} />
    {tab === 'Overview' && <div className="grid-2">
      <div><h4 className="mb">Pricing</h4><KV items={[['Rate per refill', s.rate ? inr(s.rate) : 'Not set'], ['Machines (1 refill each)', s.devices], ['Monthly value', inr(s.bottles * (s.rate || 0) + (s.machine?.mode === 'Rental' ? s.rental : 0))], ['Machines', `${s.devices} × ${prodName(db, s.machineId || 'MAC01')} · ${s.machine?.mode === 'Sold' ? `charged ${inr(s.machine.price)} each` : 'free'}`], ['Installation charge', s.install?.final ? inr(s.install.final) : '—'], ['Rate history', (s.rateHistory || []).length ? s.rateHistory.map((r) => `${inr(r.prev)} → ${inr(r.rate)} from ${fmtShort(r.from)}`).join(' · ') : 'No changes'], ['Tax', c.billing.tax], ['Credit terms', `${c.billing.terms} days`]]} /></div>
      <div><h4 className="mb">Service</h4><KV items={[['Fragrance', prodName(db, s.fragranceId)], ['Renewal day', `${s.billingDay} of every month`], ['Batteries per visit (free)', `${s.batteries ?? 0} × ${prodName(db, s.batteryId)}`], ['Last visit', fmtDate(s.lastReplace)], ['Installed', fmtDate(s.installedOn || s.start)], ['Contract end', fmtDate(s.end)], ['Staff', empName(db, s.employeeId)], ['Instructions', s.instructions || '—'], s.cancelReason && ['Cancellation', `${fmtDate(s.cancelledOn)} · ${s.cancelReason}`]]} /></div>
    </div>}
    {tab === 'Devices' && (devs.length ? <div className="scroll"><table className="tbl tbl-d"><tbody>{devs.map((d) => <tr key={d.id} className="clickable" onClick={() => open('device', d.id)}><td><b>{d.id}</b></td><td>{d.model}</td><td>{d.ownership}</td><td><Badge s={d.status} /></td></tr>)}</tbody></table></div> : <Empty icon="cpu" title="No devices linked" />)}
    {tab === 'Jobs' && (jobs.length ? <div className="scroll"><table className="tbl tbl-d"><tbody>{jobs.map((j) => <tr key={j.id} className="clickable" onClick={() => open('job', j.id)}><td><b>{j.id}</b></td><td>{j.type}</td><td><D d={j.date} /></td><td>{empName(db, j.employeeId)}</td><td><Badge s={j.status} /></td></tr>)}</tbody></table></div> : <Empty icon="droplet" title="No service jobs" />)}
    {tab === 'Invoices' && (invs.length ? <div className="scroll"><table className="tbl tbl-d"><tbody>{invs.map((i) => { const p = i.subPeriods.find((x) => x.subId === id); return <tr key={i.id} className="clickable" onClick={() => open('invoice', i.id)}><td><b>{i.number}</b></td><td>{i.mode}</td><td>{fmtShort(p.periodFrom)} – {fmtDate(p.periodTo)}</td><td className="num">{inr(sum(i.lines.filter((l) => l.subId === id), (l) => l.amount))}</td></tr>; })}</tbody></table></div> : <Empty icon="receipt" title="Not invoiced yet" />)}
    {tab === 'Change history' && <ul className="timeline">{[...s.history].reverse().map((h, i) => <li key={i}><span className="muted sm">{h.t} · {h.by}</span><b>{h.action}</b>{h.detail}</li>)}</ul>}

    {m === 'plan' && <FormModal title="Upgrade / downgrade" initial={{ planId: s.planId, amount: s.amount, effective: s.nextBill || TODAY }} onClose={() => setM(null)} fields={[{ k: 'planId', label: 'New plan', type: 'select', options: db.plans.map((p) => ({ value: p.id, label: `${p.name}${p.price ? ' · ' + inr(p.price) : ''}` })), req: true }, { k: 'amount', label: 'New billing amount (₹)', type: 'number', req: true, min: 1 }]} onSave={(v) => change(Number(v.amount) > s.amount ? 'Upgraded' : 'Downgraded', (x, d) => { const o = `${planName(d, x.planId)} ${inr(x.amount)}`; x.planId = v.planId; x.amount = Number(v.amount); return `${o} → ${planName(d, x.planId)} ${inr(x.amount)} · applies from next invoice (${fmtDate(x.nextBill)})`; })} />}
    {m === 'rate' && <FormModal title="Change refill rate" sub="Applies from the next renewal. Each bill keeps the rate it was raised at." initial={{ rate: s.rate, from: TODAY }} onClose={() => setM(null)} fields={[{ k: 'rate', label: 'New rate per refill (₹)', type: 'number', req: true, min: 1 }, { k: 'from', label: 'Effective from', type: 'date', req: true }]} onSave={(v) => change('Refill rate changed', (x) => { const o = x.rate; (x.rateHistory = x.rateHistory || []).push({ from: v.from, rate: +v.rate, prev: o }); x.rate = +v.rate; x.amount = x.bottles * x.rate; return `${inr(o)} → ${inr(x.rate)} per refill from ${fmtDate(v.from)}`; })} />}
    {m === 'qty' && <FormModal title="Change quantities" initial={{ devices: s.devices, batteries: s.batteries ?? s.devices }} onClose={() => setM(null)} fields={[{ k: 'devices', label: 'Machines (= refills per visit)', type: 'number', req: true, min: 1 }, { k: 'batteries', label: 'Free batteries per visit', type: 'number' }]} onSave={(v) => change('Quantity changed', (x) => { const o = `${x.bottles} refills/${x.devices} machines/${x.batteries} batteries`; Object.assign(x, { bottles: +v.devices, devices: +v.devices, batteries: +v.batteries || 0 }); x.amount = x.bottles * (x.rate || 0); return `${o} → ${x.bottles}/${x.devices}/${x.batteries}`; })} />}
    {m === 'frag' && <FormModal title="Change fragrance" initial={{ fragranceId: s.fragranceId }} onClose={() => setM(null)} fields={[{ k: 'fragranceId', label: 'Fragrance', type: 'select', options: db.products.map((p) => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` })), req: true }]} onSave={(v) => change('Fragrance changed', (x, d) => { const o = prodName(d, x.fragranceId); x.fragranceId = v.fragranceId; return `${o} → ${prodName(d, v.fragranceId)} from next replacement`; })} />}
    {m === 'bill' && <FormModal title="Change billing schedule" sub="Replacement schedule is not affected." initial={{ billFreq: s.billFreq, billingDay: s.billingDay, nextBill: s.nextBill, amount: s.amount, discount: s.discount, rental: s.rental, maintenance: s.maintenance }} onClose={() => setM(null)} fields={[{ k: 'billFreq', label: 'Frequency', type: 'select', options: ['Monthly', 'Quarterly', 'Half-yearly', 'Annual'], req: true }, { k: 'amount', label: 'Amount per cycle (₹)', type: 'number', req: true, min: 0 }, { k: 'nextBill', label: 'Next billing date', type: 'date', req: true }, { k: 'billingDay', label: 'Billing day', type: 'number' }, { k: 'rental', label: 'Rental / cycle', type: 'number' }, { k: 'maintenance', label: 'Maintenance / cycle', type: 'number' }, { k: 'discount', label: 'Discount / cycle', type: 'number' }]} onSave={(v) => change('Billing schedule changed', (x) => { const o = `${x.billFreq} ${inr(x.amount)} next ${fmtDate(x.nextBill)}`; Object.assign(x, { billFreq: v.billFreq, amount: +v.amount, nextBill: v.nextBill, billingDay: +v.billingDay || 1, rental: +v.rental || 0, maintenance: +v.maintenance || 0, discount: +v.discount || 0 }); return `${o} → ${x.billFreq} ${inr(x.amount)} next ${fmtDate(x.nextBill)}`; })} />}
    {m === 'rep' && <FormModal title="Change renewal day" sub="Future renewals move to the new day each month." initial={{ nextReplace: s.nextReplace || TODAY }} onClose={() => setM(null)} fields={[{ k: 'nextReplace', label: 'Next renewal date', type: 'date', req: true, hint: 'Its day of month becomes the renewal day' }]} onSave={(v) => change('Renewal day changed', (x, d) => { const o = x.billingDay; x.nextReplace = v.nextReplace; x.billingDay = +v.nextReplace.slice(8, 10); let k = 0; for (const j of d.jobs) if (j.subId === id && j.type === 'Renewal' && ['Scheduled', 'Assigned'].includes(j.status) && j.dueDate > TODAY) { j.status = 'Cancelled'; j.log.push({ t: TODAY, msg: 'Cancelled: renewal day changed' }); k++; } return `Day ${o} → day ${x.billingDay}; next renewal ${fmtDate(v.nextReplace)}${k ? `; ${k} future job(s) re-planned` : ''}`; })} />}
    {m === 'onetime' && <FormModal title="Add one-time charge" sub="Added to the next invoice for this subscription." onClose={() => setM(null)} fields={[{ k: 'desc', label: 'Description', req: true }, { k: 'amount', label: 'Amount (₹)', type: 'number', req: true, min: 1 }]} onSave={(v) => change('One-time charge added', (x) => { x.oneTime = x.oneTime || []; x.oneTime.push({ id: 'OT' + Date.now(), desc: v.desc, amount: +v.amount, billed: false }); return `${v.desc} ${inr(v.amount)}`; })} />}
    {m === 'misc' && <FormModal title="Instructions & technician" initial={{ instructions: s.instructions, employeeId: s.employeeId, billingGroup: s.billingGroup }} onClose={() => setM(null)} fields={[{ k: 'employeeId', label: 'Assigned employee', type: 'select', options: empOpts(techs(db)) }, { k: 'billingGroup', label: 'Billing group' }, { k: 'instructions', label: 'Special instructions', type: 'textarea', span: 2 }]} onSave={(v) => change('Details updated', (x) => { Object.assign(x, v); return 'Instructions / technician / group updated'; })} />}
    {m === 'renew' && <RenewForm s={s} onClose={() => setM(null)} />}
    {m === 'cancel' && <FormModal title={`Cancel ${s.id}?`} sub="Future renewals stop. Bills already raised stay as they are." ok="Cancel subscription" onClose={() => setM(null)} initial={{ prorate: true }} fields={[{ k: 'reason', label: 'Reason', type: 'select', options: ['Customer request', 'Business closed', 'Price', 'Switched vendor', 'Non-payment', 'Other'], req: true }, { k: 'prorate', label: 'Current period', type: 'toggle', toggleLabel: 'Credit unused days on the current invoice' }, { k: 'note', label: 'Notes', type: 'textarea', span: 2 }]}
       onSave={doCancel} />}
    {cancelRes && <Modal open title="Cancellation complete" onClose={() => setCancelRes(null)} footer={<Btn v="primary" onClick={() => setCancelRes(null)}>Done</Btn>}><div className="alert a-green"><Icon n="check" /><div><b>Future billing stopped</b>Open replacement jobs were cancelled. Issued invoices stay as they are; any credit for unused days is shown below.</div></div>{cancelRes.credit && <p><b>Billing:</b> {cancelRes.credit}</p>}<p className="muted">Machines are not tracked after installation, so nothing else changes.</p></Modal>}
  </Drawer>;
}
function RenewForm({ s, onClose }) {
  const { act } = useApp();
  return <FormModal title={`Renew ${s.id}`} initial={{ months: 12, amount: s.amount, bottles: s.bottles, confirmed: true }} onClose={onClose} ok="Renew"
    fields={[{ k: 'months', label: 'Extend by (months)', type: 'select', options: [{ value: 3, label: '3 months' }, { value: 6, label: '6 months' }, { value: 12, label: '12 months' }, { value: 24, label: '24 months' }], req: true }, { k: 'amount', label: 'Billing amount (₹)', type: 'number', req: true, min: 1, hint: 'Change pricing on renewal if agreed' }, { k: 'bottles', label: 'Bottles per replacement', type: 'number', req: true, min: 1 }, { k: 'confirmed', label: 'Customer confirmation', type: 'toggle', toggleLabel: 'Customer confirmed renewal' }]}
    onSave={(v) => act((d) => { const x = find(d.subscriptions, s.id); const base = x.end && x.end > TODAY ? x.end : TODAY; const oldEnd = x.end; x.end = addMonths(base, +v.months); const o = inr(x.amount); x.amount = +v.amount; x.bottles = +v.bottles; x.renewalStatus = v.confirmed ? 'Confirmed' : 'Pending';
      if (x.status === 'Expired') { x.status = 'Active'; x.nextBill = nextOnDay(x.billingDay); x.nextReplace = TODAY; }
      x.history.push({ t: TODAY, action: 'Renewed', detail: `Contract ${fmtDate(oldEnd)} → ${fmtDate(x.end)} · ${o} → ${inr(x.amount)}${v.confirmed ? ' · customer confirmed' : ''}`, by: find(d.employees, d.session.userId).name }); audit(d, 'Subscription renewed', s.id, `to ${x.end}`); }, 'Subscription renewed')} />;
}

// ======================= Lists =======================
export function Subscriptions() {
  const { db, open } = useApp(); const [tab, setTab] = useState('Active');
  const all = db.subscriptions.map((s) => { const pend = db.jobs.filter((j) => j.subId === s.id && j.type === 'Renewal' && OPEN_JOB.includes(j.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]; return { ...s, cname: custName(db, s.customerId), loc: locName(db, s.customerId, s.locationId), frag: prodName(db, s.fragranceId), next: pend?.dueDate || s.nextReplace, overdue: pend && pend.dueDate < TODAY ? diffDays(TODAY, pend.dueDate) : 0, mode: s.machine?.mode || 'Free', value: s.bottles * (s.rate || 0) }; });
  const rows = tab === 'All' ? all : all.filter((s) => s.status === tab);
  return <>
    <PageHead title="Sites & subscriptions" sub="Each site has its own refill rate, machine terms and monthly renewal day."><Btn v="primary" icon="plus" onClick={() => open('sub-new')}>New site</Btn></PageHead>
    <Tabs value={tab} onChange={setTab} tabs={['All', ...SUB_STATUSES].map((t) => ({ key: t, label: t, count: t === 'All' ? all.length : all.filter((s) => s.status === t).length }))} />
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('subscription', r.id)} searchKeys={['id', 'cname', 'loc', 'frag']} filters={[]}
      columns={[{ key: 'id', label: 'ID', render: (r) => <b>{r.id}</b> }, { key: 'cname', label: 'Customer / site', render: (r) => <>{r.cname}<div className="muted sm">{r.loc}</div></> }, { key: 'mode', label: 'Machines', render: (r) => <>{r.devices} · {r.mode === 'Sold' ? 'charged' : 'free'}</>, hideSm: true }, { key: 'value', label: 'Machines × rate', num: true, render: (r) => r.rate ? <>{r.devices} × {inr(r.rate)}<div className="muted sm">{inr(r.value)}/month</div></> : <Badge s="No rate" tone="red" /> }, { key: 'billingDay', label: 'Renewal day', num: true, hideSm: true }, { key: 'next', label: 'Next renewal', render: (r) => r.next ? <><D d={r.next} />{r.overdue > 0 && <div className="sm t-red">{r.overdue}d overdue</div>}</> : '—' }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} tone={r.status === 'Pending Installation' ? 'blue' : undefined} /> }]} /></Card>
  </>;
}
export function Plans() {
  const { db, act } = useApp(); const [m, setM] = useState(null);
  const fields = [{ k: 'name', label: 'Plan name', req: true }, { k: 'segment', label: 'Segment', type: 'select', options: ['Residential', 'Business', 'Corporate', 'Hotel', 'Hospital / Clinic', 'Retail', 'Any'] }, { k: 'billFreq', label: 'Default billing', type: 'select', options: ['Monthly', 'Quarterly', 'Annual', 'Custom'] }, { k: 'price', label: 'Price per cycle (₹)', type: 'number', min: 0 }, { k: 'bottles', label: 'Bottles', type: 'number' }, { k: 'devices', label: 'Devices', type: 'number' }, { k: 'n', label: 'Replace every', type: 'number', min: 1 }, { k: 'unit', label: 'Unit', type: 'select', options: ['days', 'months'] }, { k: 'setupFee', label: 'Setup fee (₹)', type: 'number' }, { k: 'desc', label: 'Description', type: 'textarea', span: 2 }];
  return <>
    <PageHead title="Subscription plans" sub="Templates only. Every subscription can override price, quantities and schedules."><Btn v="primary" icon="plus" onClick={() => setM({})}>New plan</Btn></PageHead>
    <div className="plans">{db.plans.map((p) => { const n = db.subscriptions.filter((s) => s.planId === p.id && s.status === 'Active').length; return <div className="card plan-card" key={p.id}><div className="card-b">
      <div className="row"><b className="grow">{p.name}</b>{p.archived && <Badge s="Archived" tone="grey" />}<Menu items={[{ label: 'Edit', icon: 'edit', onClick: () => setM(p) }, { label: p.archived ? 'Restore' : 'Archive', icon: 'archive', onClick: () => act((d) => { const x = find(d.plans, p.id); x.archived = !x.archived; }, 'Plan updated') }]} /></div>
      <div className="plan-price">{p.price ? inr(p.price) : 'Custom'}<span className="muted sm"> / {p.billFreq === 'Custom' ? 'negotiated' : p.billFreq.toLowerCase()}</span></div>
      <p className="muted sm">{p.desc}</p><KV items={[['Segment', p.segment], ['Bottles / devices', `${p.bottles} / ${p.devices}`], ['Replacement', intervalLabel(p.replaceEvery)], ['Setup fee', inr(p.setupFee)], ['Active subscriptions', n]]} />
    </div></div>; })}</div>
    {m && <FormModal title={m.id ? `Edit ${m.name}` : 'New plan'} initial={m.id ? { ...m, n: m.replaceEvery.n, unit: m.replaceEvery.unit } : { billFreq: 'Monthly', unit: 'months', n: 1, segment: 'Business' }} fields={fields} onClose={() => setM(null)}
      onSave={(v) => act((d) => { const data = { name: v.name, segment: v.segment, billFreq: v.billFreq, price: +v.price || 0, bottles: +v.bottles || 0, devices: +v.devices || 0, replaceEvery: { n: +v.n || 1, unit: v.unit }, setupFee: +v.setupFee || 0, desc: v.desc }; if (m.id) Object.assign(find(d.plans, m.id), data); else d.plans.push({ ...data, id: uid('PL', d.plans, 2) }); }, 'Plan saved')} />}
  </>;
}
export function Renewals() {
  const { db, act, open } = useApp(); const [renew, setRenew] = useState(null);
  const live = db.subscriptions.filter((s) => ['Active', 'Paused', 'Suspended'].includes(s.status) && s.end);
  const d2 = (s) => diffDays(s.end, TODAY);
  const buckets = [['Overdue', live.filter((s) => d2(s) < 0), 'red'], ['Due today', live.filter((s) => d2(s) === 0), 'red'], ['Due in 3 days', live.filter((s) => d2(s) > 0 && d2(s) <= 3), 'amber'], ['Due in 7 days', live.filter((s) => d2(s) > 3 && d2(s) <= 7), 'amber'], ['Expiring in 30 days', live.filter((s) => d2(s) > 7 && d2(s) <= 30)], ['Paused', db.subscriptions.filter((s) => s.status === 'Paused')]];
  const rows = live.filter((s) => d2(s) <= 30).concat(db.subscriptions.filter((s) => s.status === 'Paused' && !(s.end && d2(s) <= 30))).map((s) => ({ ...s, cname: custName(db, s.customerId), days: s.end ? d2(s) : 999 }));
  const setR = (id, st, msg) => act((d) => { const x = find(d.subscriptions, id); x.renewalStatus = st; x.history.push({ t: TODAY, action: `Renewal ${st.toLowerCase()}`, detail: msg, by: find(d.employees, d.session.userId).name }); }, msg);
  return <>
    <PageHead title="Renewals control centre" sub="Renewal status is tracked separately from invoice and replacement status." />
    <div className="kpis">{buckets.map(([l, list, tone]) => <Kpi key={l} label={l} value={list.length} tone={list.length ? tone : undefined} sub={inr(sum(list, (s) => s.amount)) + '/cycle'} />)}</div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('subscription', r.id)} searchKeys={['id', 'cname']} initialSort={{ key: 'days', dir: 'asc' }} filters={[{ key: 'renewal', label: 'Renewal', get: (r) => r.renewalStatus || 'Pending', options: ['Pending', 'Confirmed', 'Declined'] }]}
      columns={[{ key: 'id', label: 'Subscription', render: (r) => <b>{r.id}</b> }, { key: 'cname', label: 'Customer', render: (r) => <>{r.cname}<div className="muted sm">{locName(db, r.customerId, r.locationId)}</div></> }, { key: 'end', label: 'Contract end', render: (r) => <><D d={r.end} /><div className="muted sm">{r.days === 999 ? '' : r.days < 0 ? `${-r.days} days ago` : r.days === 0 ? 'today' : `in ${r.days} days`}</div></> }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'status', label: 'Subscription', render: (r) => <Badge s={r.status} /> }, { key: 'renewal', label: 'Renewal', sort: (r) => r.renewalStatus || 'Pending', render: (r) => <Badge s={r.renewalStatus || 'Pending'} tone={r.renewalStatus === 'Confirmed' ? 'green' : r.renewalStatus === 'Declined' ? 'red' : 'amber'} /> },
        { key: 'a', label: '', nosort: true, stop: true, render: (r) => <div className="row gap-s"><Btn sm v="primary" onClick={() => setRenew(r)}>Renew</Btn><Menu items={[{ label: 'Record customer confirmation', icon: 'check', onClick: () => setR(r.id, 'Confirmed', 'Customer confirmed renewal') }, { label: 'Mark renewal declined', icon: 'ban', onClick: () => setR(r.id, 'Declined', 'Customer declined renewal') }, { label: 'Change pricing / quantity / schedule', icon: 'edit', onClick: () => open('subscription', r.id) }]} /></div> }]} /></Card>
    {renew && <RenewForm s={find(db.subscriptions, renew.id)} onClose={() => setRenew(null)} />}
  </>;
}
export function ExpiredCancelled() {
  const { db, open } = useApp(); const [renew, setRenew] = useState(null);
  const rows = db.subscriptions.filter((s) => ['Expired', 'Cancelled'].includes(s.status)).map((s) => ({ ...s, cname: custName(db, s.customerId), recov: db.jobs.filter((j) => j.subId === s.id && j.type === 'Device Recovery').map((j) => `${j.id} (${j.status})`).join(', ') }));
  return <>
    <PageHead title="Expired & cancelled" sub="Closed subscriptions with their device-recovery status." />
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('subscription', r.id)} searchKeys={['id', 'cname']} filters={[{ key: 'status', label: 'Status', options: ['Expired', 'Cancelled'] }]}
      columns={[{ key: 'id', label: 'Subscription', render: (r) => <b>{r.id}</b> }, { key: 'cname', label: 'Customer' }, { key: 'end', label: 'Ended', render: (r) => <D d={r.cancelledOn || r.end} /> }, { key: 'reason', label: 'Reason', render: (r) => r.cancelReason || (r.status === 'Expired' ? 'Contract ended' : '—'), hideSm: true }, { key: 'recov', label: 'Device recovery', render: (r) => r.recov || <span className="muted">Not required</span> }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }, { key: 'a', label: '', nosort: true, stop: true, render: (r) => r.status === 'Expired' ? <Btn sm onClick={() => setRenew(r)}>Renew</Btn> : null }]} /></Card>
    {renew && <RenewForm s={find(db.subscriptions, renew.id)} onClose={() => setRenew(null)} />}
  </>;
}

export const OVERLAYS = { subscription: SubscriptionDrawer };
export const MODALS = { 'sub-new': SubscriptionForm };
export const PAGES = { subscriptions: Subscriptions, plans: Plans, renewals: Renewals, expired: ExpiredCancelled };
