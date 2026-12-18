'use client';
import React, { useState, useMemo } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Field, Input, Num, DateIn, Select, Seg, Tabs, Empty, D, Icon, Next, HBars, Avatar } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addMonths, monthKey, monthLabel, monthShort, monthStart, monthEnd, sum, round2 } from '@/lib/domain/util';
import { find, invBalance, customerOutstanding, customerAdvance, OPEN_JOB } from '@/lib/domain/engine';
import { custName, empName, locName, locOf, prodName, techs, empOpts } from '@/lib/domain/lookups';
import { visitState, daysLate, completeVisit, isOpen, ensureRenewalJobs } from '@/lib/domain/renewals';

const STATE_TONE = { Overdue: 'red', 'Due today': 'amber', Upcoming: 'blue', Completed: 'green', 'Completed late': 'amber', Cancelled: 'grey', Projected: 'grey' };

// ---------- Complete a renewal / installation visit ----------
export function CompleteVisit({ job, onClose }) {
  const { db, act, open } = useApp(); const sub = find(db.subscriptions, job.subId); const c = find(db.customers, job.customerId);
  const tax = c.billing.tax === 'Exempt' ? 0 : c.billing.tax === 'GST 12%' ? 12 : 18;
  const [f, setF] = useState({ date: TODAY, employeeId: job.employeeId || sub?.employeeId || '', productId: sub?.fragranceId || '', qty: sub?.devices || job.expected || 1, rate: sub?.rate || '', updateRate: false, batteries: sub?.batteries ?? sub?.devices ?? 1, batteryId: sub?.batteryId || 'BAT01', payMode: 'Paid', method: 'Cash', payAmount: '', reference: '', confirmation: locOf(db, job.customerId, job.locationId)?.contact || c.contact });
  const [err, setErr] = useState({}); const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const machine = job.type === 'Installation' && sub?.machine?.mode === 'Sold' ? sub.machine.price * (sub.devices || 1) : 0; const macItem = find(db.products, sub?.machineId || 'MAC01');
  const rental = 0;
  const installFee = job.type === 'Installation' ? sub?.install?.final || 0 : 0;
  const sub0 = round2((Number(f.qty) || 0) * (Number(f.rate) || 0) + machine + rental + installFee); const total = round2(sub0 * (1 + tax / 100));
  const prev = customerOutstanding(db, c.id); const adv = customerAdvance(db, c.id);
  const amt = f.payMode === 'Paid' ? (f.payAmount === '' ? total : Number(f.payAmount)) : f.payMode === 'Part paid' ? Number(f.payAmount) || 0 : 0;
  const pr = find(db.products, f.productId); const bat = find(db.products, f.batteryId);
  const rateChanged = sub && Number(f.rate) !== sub.rate;
  const save = () => {
    const e = {};
    if (!f.employeeId) e.employeeId = 'Who did the visit?'; if (!(f.qty > 0)) e.qty = 'Enter refills used'; if (!f.productId) e.productId = 'Choose fragrance';
    if (!(Number(f.rate) > 0)) e.rate = 'Enter this month’s rate'; if (pr && f.qty > pr.stock) e.qty = `Only ${pr.stock} in stock`; if (bat && f.batteries > bat.stock) e.batteries = `Only ${bat.stock} batteries in stock`;
    if (f.payMode === 'Part paid' && !(amt > 0 && amt < total)) e.payAmount = 'Enter the part amount received';
    if (f.payMode !== 'Not paid' && f.method !== 'Cash' && !f.reference) e.reference = f.method === 'Cheque' ? 'Cheque number' : 'UPI / bank reference';
    if (!f.confirmation) e.confirmation = 'Customer confirmation is required'; if (job.type === 'Installation' && macItem && (sub?.devices || 0) > macItem.stock) e.qty = `Only ${macItem.stock} machines in stock`;
    setErr(e); if (Object.keys(e).length) return;
    const invId = act((d) => completeVisit(d, find(d.jobs, job.id), { ...f, rate: Number(f.rate), qty: Number(f.qty), batteries: Number(f.batteries) || 0, payAmount: amt, updateRate: f.updateRate || rateChanged }), `${job.type} completed · ${f.payMode === 'Not paid' ? 'bill added to customer credit' : f.payMode === 'Part paid' ? 'part payment recorded, balance on credit' : 'paid in full'}`);
    onClose(); if (invId) open('invoice', invId);
  };
  return <Modal open size="lg" title={`Complete ${job.type.toLowerCase()} · ${c.name}`} sub={`${locName(db, job.customerId, job.locationId)} · due ${fmtDate(job.dueDate)}${daysLate(job) ? ` · ${daysLate(job)} days late` : ''}`} onClose={onClose}
    footer={<><span className="grow">Bill <b>{inr(total, 2)}</b>{f.payMode !== 'Not paid' && <> · collected <b>{inr(amt, 2)}</b></>}{amt < total - 0.5 && <> · <span className="t-red">{inr(Math.max(0, total - amt), 2)} on credit</span></>}</span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" icon="check" onClick={save}>Complete & raise bill</Btn></>}>
    <div className="grid3">
      <Field label="Completed on" req><DateIn value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>
      <Field label="Done by" req error={err.employeeId}><Select placeholder="Select…" options={empOpts(techs(db))} value={f.employeeId} onChange={(e) => set('employeeId', e.target.value)} /></Field>
      <Field label="Customer confirmation (name)" req error={err.confirmation}><Input value={f.confirmation} onChange={(e) => set('confirmation', e.target.value)} /></Field>
      <Field label="Fragrance refilled" req error={err.productId} hint={pr ? `${pr.stock} in stock` : ''}><Select options={db.products.filter((p) => (p.type || 'Refill') === 'Refill').map((p) => ({ value: p.id, label: p.name }))} value={f.productId} onChange={(e) => set('productId', e.target.value)} /></Field>
      <Field label="Refills (one per machine)" error={err.qty} hint="Change the machine count on the site if it differs"><div className="inp ro">{f.qty} machine{f.qty > 1 ? 's' : ''} = {f.qty} refill{f.qty > 1 ? 's' : ''}</div></Field>
      <Field label="Rate per refill this month (₹)" req error={err.rate} hint={sub?.rate ? (rateChanged ? `Was ₹${sub.rate}. New rate will apply to future renewals.` : `Customer’s current rate ₹${sub.rate}`) : 'No rate set yet'}><Num value={f.rate} onChange={(v) => set('rate', v)} /></Field>
      <Field label="Batteries replaced (free)" error={err.batteries} hint={bat ? `${bat.name} · ${bat.stock} in stock · not billed` : ''}><Num value={f.batteries} onChange={(v) => set('batteries', v)} /></Field>
      <Field label="Battery type"><Select options={db.products.filter((p) => p.type === 'Battery').map((p) => ({ value: p.id, label: p.name }))} value={f.batteryId} onChange={(e) => set('batteryId', e.target.value)} /></Field>
      <Field label="Photos"><Btn sm icon="camera" onClick={() => set('photos', true)}>{f.photos ? 'Sample photos attached' : 'Attach sample photos'}</Btn></Field>
    </div>
    <div className="billbox">
      <div><span>{f.qty || 0} machine(s) × {inr(f.rate || 0)} per refill</span><b>{inr((f.qty || 0) * (f.rate || 0))}</b></div>
      {machine > 0 && <div><span>{sub.devices} machine(s) charged × {inr(sub.machine.price)}</span><b>{inr(machine)}</b></div>}
      {installFee > 0 && <div><span>Installation charge</span><b>{inr(installFee)}</b></div>}
      {rental > 0 && <div><span>Machine rental</span><b>{inr(rental)}</b></div>}
      {job.type === 'Installation' && sub?.machine?.mode !== 'Sold' && <div className="muted"><span>{sub?.devices} machine(s) given free · from stock ({macItem?.stock} left)</span><b>₹0</b></div>}
      <div className="muted"><span>Batteries {f.batteries || 0} (free)</span><b>₹0</b></div>
      <div className="muted"><span>GST {tax}%</span><b>{inr(sub0 * tax / 100, 2)}</b></div>
      <div className="tot"><span>This bill</span><b>{inr(total, 2)}</b></div>
      {prev > 0 && <div className="t-red"><span>Customer already owes (earlier bills)</span><b>{inr(prev, 2)}</b></div>}
      {adv > 0 && <div className="muted"><span>Advance on file (apply from the bill later)</span><b>{inr(adv, 2)}</b></div>}
    </div>
    <h4>Payment at this visit</h4>
    <div className="grid3">
      <Field label="Did the customer pay?" span={3}><Seg options={['Paid', 'Part paid', 'Not paid']} value={f.payMode} onChange={(v) => setF((p) => ({ ...p, payMode: v, payAmount: '' }))} /></Field>
      {f.payMode !== 'Not paid' && <>
        <Field label="Amount received (₹)" error={err.payAmount} hint={f.payMode === 'Paid' && prev > 0 ? `Enter up to ${inr(total + prev)} if they also clear earlier bills` : ''}><Num value={f.payMode === 'Paid' && f.payAmount === '' ? total : f.payAmount} onChange={(v) => set('payAmount', v)} /></Field>
        <Field label="Mode"><Select options={['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Razorpay']} value={f.method} onChange={(e) => set('method', e.target.value)} /></Field>
        {f.method !== 'Cash' && <Field label="Into account"><Select options={db.bankAccounts.map((b) => ({ value: b.id, label: b.name }))} value={f.bankId || db.bankAccounts[0]?.id} onChange={(e) => set('bankId', e.target.value)} /></Field>}
        <Field label="Reference" error={err.reference}><Input value={f.reference} placeholder={f.method === 'Cash' ? 'Optional' : f.method === 'Cheque' ? 'Cheque no.' : 'UPI / UTR no.'} onChange={(e) => set('reference', e.target.value)} /></Field>
      </>}
    </div>
    {f.payMode === 'Not paid' && <div className="alert a-amber"><Icon n="clock" /><div><b>Bill goes to the customer’s credit</b>It shows in Outstanding and the customer ledger until they pay. They can pay several bills together later.</div></div>}
  </Modal>;
}

// ---------- Monthly renewals board ----------
export function Renewals() {
  const { db, act, open, toast } = useApp();
  const months = [-2, -1, 0, 1].map((k) => monthKey(addMonths(monthStart(TODAY), k)));
  const [m, setM] = useState(monthKey(TODAY)); const [tab, setTab] = useState('Overdue'); const [tech, setTech] = useState(''); const [cv, setCv] = useState(null);
  const from = m + '-01', to = monthEnd(from);
  const jobs = db.jobs.filter((j) => (j.type === 'Renewal' || j.type === 'Installation') && j.status !== 'Failed Visit' && j.dueDate >= from && j.dueDate <= to);
  // future months: project from each active site's schedule
  const projected = m > monthKey(TODAY) ? db.subscriptions.filter((s) => s.status === 'Active' && s.nextReplace).map((s) => { let d = s.nextReplace; while (d < from) d = addMonths(d, 1); return d <= to ? { id: 'P-' + s.id, type: 'Renewal', customerId: s.customerId, locationId: s.locationId, subId: s.id, dueDate: d, date: d, expected: s.bottles, employeeId: s.employeeId, status: 'Projected', projected: true } : null; }).filter(Boolean) : [];
  const rows = [...jobs, ...projected].map((j) => { const s = find(db.subscriptions, j.subId); const inv = j.invoiceId ? find(db.invoices, j.invoiceId) : null; const st = j.projected ? 'Projected' : visitState(j); return { ...j, st, late: j.projected ? 0 : daysLate(j), cname: custName(db, j.customerId), loc: locName(db, j.customerId, j.locationId), tech: empName(db, j.employeeId), rate: s?.rate || 0, value: inv ? inv.total : round2((s?.devices || 0) * (s?.rate || 0)), bill: inv, bal: inv ? invBalance(db, inv) : null }; }).filter((r) => !tech || r.employeeId === tech);
  const cnt = (f) => rows.filter(f).length;
  const done = rows.filter((r) => r.st.startsWith('Completed')); const overdue = rows.filter((r) => r.st === 'Overdue'); const pending = rows.filter((r) => ['Overdue', 'Due today', 'Upcoming', 'Projected'].includes(r.st));
  const billed = sum(done, (r) => r.bill?.total || 0); const collected = sum(done, (r) => (r.bill ? r.bill.total - Math.max(0, r.bal) : 0));
  const tabs = { Overdue: (r) => r.st === 'Overdue', 'Due today': (r) => r.st === 'Due today', Upcoming: (r) => r.st === 'Upcoming' || r.st === 'Projected', Completed: (r) => r.st.startsWith('Completed'), 'On credit': (r) => r.bill && r.bal > 0.5, All: () => true };
  const pick = (r, eid) => act((d) => { const j = find(d.jobs, r.id); j.employeeId = eid; if (j.status === 'Scheduled') j.status = 'Assigned'; j.log.push({ t: TODAY, msg: `Assigned to ${empName(d, eid)}` }); }, `Assigned to ${empName(db, eid)}`);
  const perTech = techs(db).map((e) => ({ label: e.name, value: rows.filter((r) => r.employeeId === e.id && r.st === 'Overdue').length, extra: rows.filter((r) => r.employeeId === e.id && ['Overdue', 'Due today', 'Upcoming'].includes(r.st)).length })).filter((x) => x.extra);
  const isCur = m === monthKey(TODAY);
  return <>
    <PageHead title="Renewals" sub="Every site is refilled monthly on its installation day. Late visits show as overdue until done; the bill is raised at the visit."><Seg options={months.map((x) => ({ value: x, label: monthShort(x) + (x === monthKey(TODAY) ? ' (this month)' : '') }))} value={m} onChange={(x) => { setM(x); setTab(x < monthKey(TODAY) ? 'Completed' : x > monthKey(TODAY) ? 'Upcoming' : 'Overdue'); }} />
      {isCur && <Btn icon="refresh" onClick={() => { const n = act((d) => ensureRenewalJobs(d, monthEnd(TODAY)).length); toast(n ? `${n} renewal job(s) created` : 'All renewals for this month already exist'); }}>Create this month’s jobs</Btn>}</PageHead>
    <div className="kpis">
      <Kpi label={`Due in ${monthShort(m)}`} value={rows.length} sub="sites" />
      <Kpi label="Completed" value={done.length} sub={`${cnt((r) => r.st === 'Completed late')} late`} tone="teal" onClick={() => setTab('Completed')} />
      <Kpi label="Overdue · not done" value={overdue.length} sub={overdue.length ? `oldest ${Math.max(...overdue.map((r) => r.late))} days late` : 'none'} tone={overdue.length ? 'red' : undefined} onClick={() => setTab('Overdue')} />
      <Kpi label="Still to come" value={cnt((r) => ['Due today', 'Upcoming', 'Projected'].includes(r.st))} onClick={() => setTab('Upcoming')} />
      <Kpi label="Completion" value={rows.length ? Math.round((done.length / rows.length) * 100) + '%' : '—'} sub={`${pending.length} places not completed`} />
      <Kpi label="Billed / collected" value={inr(billed)} sub={`${inr(collected)} collected · ${inr(billed - collected)} on credit`} />
    </div>
    <div className="grid-2-1">
      <Card pad={false}>
        <div className="pad-x row wrap gap"><Tabs small value={tab} onChange={setTab} tabs={Object.keys(tabs).map((k) => ({ key: k, label: k, count: cnt(tabs[k]) }))} /><span className="grow" /><select className="inp inp-sm" value={tech} onChange={(e) => setTech(e.target.value)} aria-label="Technician"><option value="">All staff</option>{techs(db).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
        <DataTable rows={rows.filter(tabs[tab])} onRow={(r) => !r.projected && open('job', r.id)} searchKeys={['cname', 'loc', 'tech', 'id']} initialSort={{ key: 'dueDate', dir: tab === 'Completed' ? 'desc' : 'asc' }}
          empty={<Empty icon="check" title={tab === 'Overdue' ? 'Nothing overdue' : 'Nothing here'} sub={tab === 'Overdue' ? 'Every renewal due so far this month is done.' : ''} />}
          columns={[{ key: 'cname', label: 'Customer / site', render: (r) => <><b>{r.cname}</b><div className="muted sm">{r.loc}{r.type === 'Installation' ? ' · installation' : ''}</div></> },
            { key: 'dueDate', label: 'Due', render: (r) => <><D d={r.dueDate} />{r.status === 'Rescheduled' && <div className="sm muted">visit {fmtShort(r.date)}</div>}</> },
            { key: 'st', label: 'Status', render: (r) => <><Badge s={r.st} tone={STATE_TONE[r.st]}>{r.st === 'Overdue' ? `Overdue ${r.late}d` : r.st === 'Completed late' ? `Done ${r.late}d late` : r.st}</Badge>{r.status === 'In Progress' && <div className="sm muted">in progress</div>}</> },
            { key: 'tech', label: 'Staff', stop: true, render: (r) => r.projected || r.st.startsWith('Completed') ? r.tech : <select className="inp inp-sm" value={r.employeeId || ''} onChange={(e) => pick(r, e.target.value)} aria-label="Assign"><option value="" disabled>Pick staff…</option>{techs(db).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select> },
            { key: 'value', label: 'Bill', num: true, render: (r) => r.bill ? inr(r.bill.total) : r.rate ? <span className="muted">{inr(r.value)} est.</span> : <Badge s="No rate" tone="red" /> },
            { key: 'pay', label: 'Payment', sort: (r) => r.bal ?? 9e9, render: (r) => !r.bill ? (r.projected ? '' : '—') : r.bal <= 0.5 ? <Badge s="Paid" /> : <Badge s={r.bal < r.bill.total - 0.5 ? 'Part paid' : 'On credit'} tone={r.bal < r.bill.total - 0.5 ? 'amber' : 'red'} /> },
            { key: 'a', label: '', nosort: true, stop: true, render: (r) => !r.projected && isOpen(r) ? <Btn sm v="primary" onClick={() => setCv(find(db.jobs, r.id))}>Complete</Btn> : null }]} />
      </Card>
      <div>
        <Card title="Overdue by staff">{perTech.length ? <HBars data={perTech} fmt={(v, d) => `${v} overdue / ${d.extra} open`} /> : <Empty icon="check" title="No open renewals" />}</Card>
        <Card title="How renewals work"><ol className="howto"><li>A site installed on the <b>15th</b> is due on the 15th every month.</li><li>Not done by then? It shows <b>Overdue</b> with days late.</li><li>Staff complete it: refills, free batteries, this month’s rate.</li><li>Record <b>Paid</b>, <b>Part paid</b> or <b>Not paid</b> (credit).</li><li>Next due date stays on the 15th even if this visit was late.</li></ol></Card>
      </div>
    </div>
    {cv && <CompleteVisit job={cv} onClose={() => setCv(null)} />}
  </>;
}
export const PAGES = { renewals: Renewals, 'replacement-jobs': Renewals };
