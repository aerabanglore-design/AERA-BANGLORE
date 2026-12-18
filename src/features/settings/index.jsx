'use client';
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Field, Input, Num, DateIn, Select, Tabs, Seg, KV, Empty, D, Icon, Toggle, LineChart, BarChart, Donut, HBars, Legend } from '@/components/ui/index';
import { TODAY, inr, inrK, fmtDate, addDays, addMonths, monthEnd, monthKey, monthLabel, monthShort, monthStart, sum, groupBy, round2, diffDays } from '@/lib/domain/util';
import { find, isOverdue, invStatus, invBalance, invPaid, OPEN_JOB, FREQ_MONTHS, intervalLabel } from '@/lib/domain/engine';
import { custName, empName, locName, prodName, planName, ROLES, OWNERSHIP, itemTypes } from '@/lib/domain/lookups';
import { mrrOf } from '@/lib/domain/engine';
import { buildJournal, profitAndLoss } from '@/lib/domain/accounts';
import { perfRows } from '@/features/staff/index';

const monthsBetween = (from, to) => { const out = []; let m = monthStart(from); while (m <= to) { out.push(monthKey(m)); m = addMonths(m, 1); } return out; };
const net = (i) => i.subtotal - i.discount;
const cogs = (db, f) => sum(db.jobs.filter((j) => j.status === 'Completed' && f(j)), (j) => (j.actual || 0) * (find(db.products, find(db.subscriptions, j.subId)?.fragranceId)?.cost || 0));

const REPORTS = {
  Financial: {
    'Monthly Revenue': (db, from, to) => { const ms = monthsBetween(from, to); const f = db.invoices.filter((i) => i.state === 'final'); const r = ms.map((m) => { const l = f.filter((i) => monthKey(i.date) === m); const lg = db.legacy.find((x) => x.m === m); return [monthLabel(m), l.length || (lg ? '(imported)' : 0), lg && !l.length ? lg.billed / 1.18 : sum(l, net), lg && !l.length ? lg.billed - lg.billed / 1.18 : sum(l, (i) => i.tax), lg && !l.length ? lg.billed : sum(l, (i) => i.total)]; }); return { cols: ['Month', 'Invoices', 'Net revenue', 'GST', 'Gross billed'], money: [2, 3, 4], rows: r, chart: { labels: ms.map(monthShort), series: [{ name: 'Gross billed', data: r.map((x) => x[4]) }] } }; },
    'Monthly Collections': (db, from, to) => { const ms = monthsBetween(from, to); const p = db.payments.filter((x) => x.status === 'Verified'); const r = ms.map((m) => { const l = p.filter((x) => monthKey(x.date) === m); const lg = db.legacy.find((x) => x.m === m); const s = (k) => sum(l.filter((x) => x.method === k), (x) => x.amount); return [monthLabel(m), lg && !l.length ? lg.collected : sum(l, (x) => x.amount), s('Cash'), s('UPI'), s('Bank Transfer'), s('Razorpay')]; }); return { cols: ['Month', 'Collected', 'Cash', 'UPI', 'Bank', 'Razorpay'], money: [1, 2, 3, 4, 5], rows: r, chart: { labels: ms.map(monthShort), series: [{ name: 'Collected', data: r.map((x) => x[1]) }] } }; },
    'Outstanding Payments': (db) => ({ cols: ['Customer', 'Open invoices', 'Outstanding', 'Oldest due'], money: [2], rows: Object.entries(groupBy(db.invoices.filter((i) => invBalance(db, i) > 0), (i) => i.customerId)).map(([c, l]) => [custName(db, c), l.length, sum(l, (i) => invBalance(db, i)), fmtDate(l.map((i) => i.due).sort()[0])]).sort((a, b) => b[2] - a[2]) }),
    'Overdue Invoices': (db) => ({ cols: ['Invoice', 'Customer', 'Due', 'Days overdue', 'Balance'], money: [4], rows: db.invoices.filter((i) => isOverdue(db, i)).map((i) => [i.number, custName(db, i.customerId), fmtDate(i.due), diffDays(TODAY, i.due), invBalance(db, i)]).sort((a, b) => b[3] - a[3]) }),
    MRR: (db) => { const a = db.subscriptions.filter((s) => s.status === 'Active'); return { cols: ['Plan', 'Subscriptions', 'MRR', 'Share'], money: [2], rows: Object.entries(groupBy(a, (s) => s.planId)).map(([p, l]) => [planName(db, p), l.length, Math.round(sum(l, mrrOf)), Math.round((sum(l, mrrOf) / sum(a, mrrOf)) * 100) + '%']).sort((x, y) => y[2] - x[2]), foot: ['Total', a.length, Math.round(sum(a, mrrOf)), '100%'] }; },
    'Customer Profitability': (db, from, to) => ({ cols: ['Customer', 'Net revenue', 'Bottle cost', 'Gross margin', 'Margin %'], money: [1, 2, 3], rows: db.customers.map((c) => { const rev = sum(db.invoices.filter((i) => i.customerId === c.id && i.state === 'final' && i.date >= from && i.date <= to), net); const cost = cogs(db, (j) => j.customerId === c.id && j.date >= from && j.date <= to); return [c.name, rev, cost, rev - cost, rev ? Math.round(((rev - cost) / rev) * 100) + '%' : '—']; }).filter((r) => r[1] || r[2]).sort((a, b) => b[3] - a[3]) }),
    'Subscription Revenue': (db, from, to) => ({ cols: ['Subscription', 'Customer', 'Location', 'Billed (net)', 'Status'], money: [3], rows: db.subscriptions.map((s) => [s.id, custName(db, s.customerId), locName(db, s.customerId, s.locationId), sum(db.invoices.filter((i) => i.state === 'final' && i.date >= from && i.date <= to).flatMap((i) => i.lines.filter((l) => l.subId === s.id)), (l) => l.amount), s.status]).sort((a, b) => b[3] - a[3]) }),
    'Expense Summary': (db, from, to) => { const e = db.expenses.filter((x) => x.status === 'Approved' && x.date >= from && x.date <= to); return { cols: ['Category', 'Entries', 'Amount'], money: [2], rows: Object.entries(groupBy(e, (x) => x.category)).map(([k, l]) => [k, l.length, sum(l, (x) => x.amount)]).sort((a, b) => b[2] - a[2]), foot: ['Total', e.length, sum(e, (x) => x.amount)] }; },
    'Profit Overview': (db, from, to) => { const J = buildJournal(db); const ms = monthsBetween(from, to).filter((m) => m >= db.books.start.slice(0, 7)); const r = ms.map((m) => { const p = profitAndLoss(J, m + '-01', monthEnd(m + '-01')); return [monthLabel(m), p.net, p.cogs, p.opexTotal, p.dep, p.profit]; }); return { cols: ['Month', 'Net revenue', 'Bottles consumed', 'Operating expenses', 'Depreciation', 'Net profit'], money: [1, 2, 3, 4, 5], rows: r, note: 'From the books (Accounts → Profit & Loss). Salaries and depreciation post at month end.', chart: { labels: ms.map(monthShort), series: [{ name: 'Net revenue', data: r.map((x) => x[1]) }, { name: 'Net profit', data: r.map((x) => Math.max(0, x[5])), color: 'var(--c3)' }] } }; },
  },
  Operational: {
    'Monthly Renewal Completion': (db, from, to) => { const ms = monthsBetween(from, to).filter((m) => m >= db.books.start.slice(0, 7)); const jobs = db.jobs.filter((j) => (j.type === 'Renewal' || j.type === 'Installation') && !['Failed Visit', 'Cancelled'].includes(j.status)); const r = ms.map((m) => { const l = jobs.filter((j) => j.dueDate.startsWith(m)); const done = l.filter((j) => j.status === 'Completed'); const late = done.filter((j) => (j.completedOn || j.date) > j.dueDate); const od = l.filter((j) => j.status !== 'Completed' && j.dueDate < TODAY); return [monthLabel(m), l.length, done.length, late.length, od.length, l.length - done.length, l.length ? Math.round((done.length / l.length) * 100) + '%' : '—']; }); const pend = jobs.filter((j) => j.status !== 'Completed' && j.dueDate < TODAY); return { cols: ['Month', 'Sites due', 'Completed', 'of which late', 'Overdue (not done)', 'Not completed', 'Completion'], rows: r, note: pend.length ? `Overdue now: ${pend.map((j) => `${custName(db, j.customerId)} (${locName(db, j.customerId, j.locationId)}, due ${fmtDate(j.dueDate)})`).join('; ')}` : 'Nothing overdue.' }; },
    'Bottle Consumption': (db, from, to) => { const j = db.movements.filter((m) => m.qty < 0 && /replacement|Allocation/.test(m.type) && m.date >= from && m.date <= to); return { cols: ['Fragrance', 'Bottles used', 'Cost'], money: [2], rows: Object.entries(groupBy(j, (m) => m.productId)).map(([p, l]) => [prodName(db, p), -sum(l, (m) => m.qty), -sum(l, (m) => m.qty) * find(db.products, p).cost]).sort((a, b) => b[1] - a[1]) }; },
    'Device Allocation': (db) => ({ cols: ['Ownership', 'Installed', 'Reserved', 'In store', 'Other'], rows: OWNERSHIP.map((o) => { const l = db.devices.filter((d) => d.ownership === o); return [o, l.filter((d) => d.status === 'Installed').length, l.filter((d) => d.status === 'Reserved').length, l.filter((d) => d.status === 'Available').length, l.filter((d) => !['Installed', 'Reserved', 'Available'].includes(d.status)).length]; }) }),
    'Device Maintenance': (db, from, to) => ({ cols: ['Date', 'Device', 'Type', 'Notes', 'Cost'], money: [4], rows: db.devices.flatMap((d) => d.maint.filter((m) => m.date >= from && m.date <= to && !['Registered', 'Assigned'].includes(m.type)).map((m) => [fmtDate(m.date), d.id, m.type, m.notes, m.cost])).sort((a, b) => b[0].localeCompare(a[0])) }),
    'Pending Renewals': (db) => ({ cols: ['Job', 'Customer', 'Date', 'Bottles', 'Technician', 'Status'], rows: db.jobs.filter((j) => j.type === 'Renewal' && OPEN_JOB.includes(j.status)).sort((a, b) => a.date.localeCompare(b.date)).map((j) => [j.id, custName(db, j.customerId), fmtDate(j.date), j.expected, empName(db, j.employeeId), j.status]) }),
    'Completed Service Jobs': (db, from, to) => ({ cols: ['Job', 'Type', 'Customer', 'Date', 'Bottles', 'Technician'], rows: db.jobs.filter((j) => j.status === 'Completed' && j.date >= from && j.date <= to).map((j) => [j.id, j.type, custName(db, j.customerId), fmtDate(j.date), j.actual ?? '—', empName(db, j.employeeId)]) }),
    'Failed Visits': (db, from, to) => ({ cols: ['Job', 'Customer', 'Date', 'Reason', 'Technician'], rows: db.jobs.filter((j) => j.status === 'Failed Visit' && j.date >= from && j.date <= to).map((j) => [j.id, custName(db, j.customerId), fmtDate(j.date), j.failReason, empName(db, j.employeeId)]) }),
    'Employee Performance': (db, from) => ({ cols: ['Technician', 'Completed', 'Failed', 'Success %', 'On-time %', 'Bottles'], rows: perfRows(db, from).map((r) => [r.name, r.done, r.failed, r.rate + '%', r.onTime + '%', r.bottles]) }),
    'Inventory Valuation': (db) => ({ cols: ['Product', 'On hand', 'Unit cost', 'Value'], money: [2, 3], rows: db.products.map((p) => [p.name, p.stock, p.cost, p.stock * p.cost]).sort((a, b) => b[3] - a[3]), foot: ['Total', sum(db.products, (p) => p.stock), '', sum(db.products, (p) => p.stock * p.cost)] }),
  },
  Customer: {
    'New Customers': (db, from, to) => ({ cols: ['Customer', 'Type', 'Source', 'Created', 'Sales owner'], rows: db.customers.filter((c) => c.created >= from && c.created <= to).map((c) => [c.name, c.type, c.source, fmtDate(c.created), empName(db, c.salesRep)]) }),
    'Active Customers': (db) => ({ cols: ['Customer', 'Type', 'Active subscriptions', 'Monthly billing'], money: [3], rows: db.customers.map((c) => { const s = db.subscriptions.filter((x) => x.customerId === c.id && x.status === 'Active'); return [c.name, c.type, s.length, Math.round(sum(s, mrrOf))]; }).filter((r) => r[2]).sort((a, b) => b[3] - a[3]) }),
    'Inactive Customers': (db) => ({ cols: ['Customer', 'Type', 'Last subscription status', 'Ended'], rows: db.customers.filter((c) => !db.subscriptions.some((s) => s.customerId === c.id && s.status === 'Active')).map((c) => { const s = db.subscriptions.filter((x) => x.customerId === c.id).slice(-1)[0]; return [c.name, c.type, s?.status || 'No subscription', fmtDate(s?.cancelledOn || s?.end)]; }) }),
    'Customer Retention': (db) => { const total = db.customers.length; const active = new Set(db.subscriptions.filter((s) => s.status === 'Active').map((s) => s.customerId)).size; const churn = db.customers.filter((c) => db.subscriptions.some((s) => s.customerId === c.id) && !db.subscriptions.some((s) => s.customerId === c.id && ['Active', 'Paused'].includes(s.status))).length; const renewed = db.subscriptions.filter((s) => s.history.some((h) => h.action === 'Renewed') || s.instructions.includes('Renewed')).length; return { cols: ['Metric', 'Value'], rows: [['Customers ever', total], ['With active subscription', active], ['Paused only', db.customers.filter((c) => !db.subscriptions.some((s) => s.customerId === c.id && s.status === 'Active') && db.subscriptions.some((s) => s.customerId === c.id && s.status === 'Paused')).length], ['Churned (expired/cancelled)', churn], ['Retention rate', Math.round(((total - churn) / total) * 100) + '%'], ['Renewed contracts', renewed]] }; },
    'Subscription Distribution': (db) => ({ cols: ['Plan', 'Active', 'Paused', 'Expired / cancelled'], rows: db.plans.map((p) => { const l = db.subscriptions.filter((s) => s.planId === p.id); return [p.name, l.filter((s) => s.status === 'Active').length, l.filter((s) => s.status === 'Paused').length, l.filter((s) => ['Expired', 'Cancelled'].includes(s.status)).length]; }) }),
    'Customer-wise Revenue': (db, from, to) => ({ cols: ['Customer', 'Invoiced', 'Collected', 'Outstanding'], money: [1, 2, 3], rows: db.customers.map((c) => { const inv = db.invoices.filter((i) => i.customerId === c.id && i.state === 'final' && i.date >= from && i.date <= to); return [c.name, sum(inv, (i) => i.total), sum(inv, (i) => invPaid(db, i.id)), sum(inv, (i) => Math.max(0, invBalance(db, i)))]; }).filter((r) => r[1]).sort((a, b) => b[1] - a[1]) }),
  },
};

export function Reports() {
  const { db, toast } = useApp(); const [cat, setCat] = useState('Financial'); const [rep, setRep] = useState('Monthly Revenue'); const [from, setFrom] = useState('2026-06-01'); const [to, setTo] = useState(TODAY); const [exp, setExp] = useState(null);
  const r = REPORTS[cat][rep] ? REPORTS[cat][rep](db, from, to) : null;
  const fmt = (v, i) => (r.money?.includes(i) && typeof v === 'number' ? inr(v) : v);
  const csv = r ? [r.cols.join(','), ...r.rows.map((x) => x.map((v) => `"${v}"`).join(','))].join('\n') : '';
  return <>
    <PageHead title="Reports" sub="Financial, operational and customer reports with date filters."><DateIn value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" style={{ width: 150 }} /><DateIn value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" style={{ width: 150 }} /><Btn icon="download" onClick={() => setExp('csv')}>Export</Btn></PageHead>
    <div className="reports">
      <nav className="rnav">{Object.keys(REPORTS).map((c) => <div key={c}><span>{c}</span>{Object.keys(REPORTS[c]).map((k) => <button key={k} className={'ni' + (rep === k ? ' on' : '')} onClick={() => { setCat(c); setRep(k); }}>{k}</button>)}</div>)}</nav>
      <div>{r && <Card title={rep} sub={`${fmtDate(from)} – ${fmtDate(to)} · ${r.rows.length} rows`}>
        {r.chart && <><Legend items={r.chart.series.map((s) => ({ label: s.name, color: s.color }))} /><BarChart labels={r.chart.labels} series={r.chart.series} money height={200} /></>}
        {r.note && <p className="muted sm">{r.note}</p>}
        {r.rows.length ? <div className="scroll"><table className="tbl tbl-d"><thead><tr>{r.cols.map((c, i) => <th key={c} className={i && (typeof r.rows[0]?.[i] === 'number') ? 'num' : ''}>{c}</th>)}</tr></thead><tbody>{r.rows.map((row, k) => <tr key={k}>{row.map((v, i) => <td key={i} className={typeof v === 'number' ? 'num' : ''}>{fmt(v, i)}</td>)}</tr>)}{r.foot && <tr className="rowsub">{r.foot.map((v, i) => <td key={i} className={typeof v === 'number' ? 'num' : ''}><b>{fmt(v, i)}</b></td>)}</tr>}</tbody></table></div> : <Empty title="No data in this range" sub="Widen the date range." />}
      </Card>}</div>
    </div>
    {exp && <Modal open size="lg" title={`Export · ${rep}`} sub="File download is simulated in this sandbox. Copy the CSV, or use the PDF preview." onClose={() => setExp(null)} footer={<><Btn icon="copy" onClick={() => navigator.clipboard?.writeText(csv).then(() => toast('CSV copied'), () => toast('Copy blocked', 'red'))}>Copy CSV</Btn><Btn onClick={() => setExp(null)}>Close</Btn></>}><pre className="csv">{csv}</pre></Modal>}
  </>;
}

export function Analytics() {
  const { db } = useApp();
  const active = db.subscriptions.filter((s) => s.status === 'Active');
  const ms = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const lg = (m) => db.legacy.find((x) => x.m === m);
  const fin = db.invoices.filter((i) => i.state === 'final');
  const billed = ms.map((m) => lg(m)?.billed ?? sum(fin.filter((i) => monthKey(i.date) === m), (i) => i.total));
  const coll = ms.map((m) => lg(m)?.collected ?? sum(db.payments.filter((p) => p.status === 'Verified' && monthKey(p.date) === m), (p) => p.amount));
  const arpa = Math.round(sum(active, mrrOf) / new Set(active.map((s) => s.customerId)).size);
  const byType = Object.entries(groupBy(active, (s) => find(db.customers, s.customerId).type)).map(([k, l]) => ({ label: k, value: Math.round(sum(l, mrrOf)) })).sort((a, b) => b.value - a.value);
  const byFreq = Object.entries(groupBy(active, (s) => intervalLabel(s.replaceEvery))).map(([k, l]) => ({ label: k, value: l.length }));
  const byCity = Object.entries(groupBy(active, (s) => { const a = (find(db.customers, s.customerId).locations.find((l) => l.id === s.locationId)?.address || ''); return ['Bengaluru', 'Bangalore', 'Indiranagar', 'Koramangala', 'Whitefield', 'HSR Layout', 'Jayanagar', 'Electronic City', 'Hebbal', 'Marathahalli', 'Yelahanka', 'Kochi', 'Kakkanad', 'Ernakulam', 'Thiruvananthapuram', 'Thrissur', 'Kottayam', 'Kozhikode', 'Munnar', 'Alappuzha', 'Kollam', 'Aluva'].find((c) => a.includes(c)) || 'Other'; })).map(([k, l]) => ({ label: k, value: Math.round(sum(l, mrrOf)) })).sort((a, b) => b.value - a.value);
  const collRate = Math.round((sum(coll.slice(-2)) / sum(billed.slice(-2))) * 100);
  const top = db.customers.map((c) => ({ label: c.name, value: Math.round(sum(active.filter((s) => s.customerId === c.id), mrrOf)) })).sort((a, b) => b.value - a.value).slice(0, 8);
  const topShare = Math.round((sum(top.slice(0, 3), (t) => t.value) / sum(active, mrrOf)) * 100);
  return <>
    <PageHead title="Business analytics" sub="Revenue quality, concentration and service mix." />
    <div className="kpis"><Kpi label="MRR" value={inr(sum(active, mrrOf))} tone="teal" /><Kpi label="ARR run-rate" value={inrK(sum(active, mrrOf) * 12)} /><Kpi label="Avg revenue per customer" value={inr(arpa)} sub="per month" /><Kpi label="Collection rate (Oct–Nov)" value={collRate + '%'} /><Kpi label="Top-3 customer share" value={topShare + '%'} sub="of MRR" tone={topShare > 40 ? 'amber' : undefined} /></div>
    <div className="grid-2-1"><Card title="Billed vs collected, 6 months" sub="Jun–Sep imported (sample)"><Legend items={[{ label: 'Billed' }, { label: 'Collected' }]} /><LineChart labels={ms.map(monthShort)} series={[{ name: 'Billed', data: billed }, { name: 'Collected', data: coll }]} money /></Card><Card title="MRR by segment"><Donut data={byType} money center={[inrK(sum(active, mrrOf)), 'MRR']} /></Card></div>
    <div className="grid-3"><Card title="Top customers by MRR"><HBars data={top} money /></Card><Card title="MRR by city"><HBars data={byCity} money /></Card><Card title="Replacement intervals in use"><HBars data={byFreq} /></Card></div>
  </>;
}

// ======================= Settings =======================
export function Settings() {
  const { db, act, can, cloud } = useApp(); const [tab, setTab] = useState('Company'); const [s, setS] = useState(() => JSON.parse(JSON.stringify(db.settings)));
  const set = (sec, k, v) => setS({ ...s, [sec]: { ...s[sec], [k]: v } }); const dirty = JSON.stringify(s) !== JSON.stringify(db.settings);
  const ro = !can('admin', 'full');
  const save = () => act((d) => { d.settings = JSON.parse(JSON.stringify(s)); d.audit.unshift({ id: 'AL' + Date.now(), ts: `${TODAY} ${new Date().toTimeString().slice(0, 5)}`, user: find(d.employees, d.session.userId).name, action: 'Settings changed', entity: tab, detail: '' }); }, 'Settings saved');
  const T = (sec, k, label, o = {}) => <Field label={label} hint={o.hint} span={o.span}>{o.type === 'select' ? <Select options={o.options} value={s[sec][k]} onChange={(e) => set(sec, k, e.target.value)} disabled={ro} /> : o.type === 'number' ? <Num value={s[sec][k]} onChange={(v) => set(sec, k, v)} disabled={ro} /> : o.type === 'toggle' ? <Toggle checked={s[sec][k]} onChange={(v) => !ro && set(sec, k, v)} label={o.tl} /> : <Input value={s[sec][k]} onChange={(e) => set(sec, k, e.target.value)} disabled={ro} />}</Field>;
  return <>
    <PageHead title="Settings" sub={ro ? 'View only for your role.' : 'Company, billing, subscription, device and inventory defaults.'}><Btn v="primary" disabled={!dirty || ro} onClick={save}>Save changes</Btn>{dirty && <Btn v="ghost" onClick={() => setS(JSON.parse(JSON.stringify(db.settings)))}>Discard</Btn>}</PageHead>
    <Tabs value={tab} onChange={setTab} tabs={['Company', 'Billing', 'GST & HSN', ...(cloud ? ['Logins'] : [])]} />
    <Card>
      {tab === 'Logins' && <LoginsPanel />}
      {tab === 'GST & HSN' && <><div className="grid3">{T('hsn', 'refill', 'HSN · Refills')}{T('hsn', 'machine', 'HSN · Machines')}{T('hsn', 'service', 'SAC · Installation service')}</div><p className="muted sm mt">These are sample codes. Confirm the correct HSN/SAC and GST rate with your accountant before using live bills.</p></>}
      {tab === 'Company' && <div className="grid2">{T('company', 'name', 'Company name')}{T('company', 'legal', 'Legal name')}{T('company', 'logo', 'Logo initials', { hint: 'Logo upload stored in Supabase Storage in production' })}{T('company', 'gstin', 'Company GSTIN', { hint: 'Printed on every bill' })}{T('company', 'stateCode', 'Company state code', { hint: '29 = Karnataka (Bengaluru). Other states get IGST' })}{T('company', 'upiId', 'UPI ID for bill QR', { hint: 'e.g. yourname@hdfcbank' })}{T('company', 'bankLine', 'Bank details on bill')}{T('company', 'phone', 'Phone')}{T('company', 'email', 'Email')}{T('company', 'address', 'Address', { span: 2 })}{T('company', 'footer', 'Invoice footer', { span: 2 })}</div>}
      {tab === 'Billing' && <><div className="grid3">{T('billing', 'prefix', 'Invoice prefix', { hint: `Next: ${s.billing.prefix}-${TODAY.slice(0, 4)}-${String(s.billing.nextNumber).padStart(4, '0')}` })}{T('billing', 'nextNumber', 'Next invoice number', { type: 'number' })}{T('billing', 'terms', 'Default credit days', { type: 'number' })}{T('billing', 'taxDefault', 'Default tax', { type: 'select', options: ['GST 18%', 'GST 12%', 'Exempt'] })}</div>
        </>}
      {tab === 'Subscriptions' && <div className="grid2">{T('subscription', 'billFreq', 'Default billing frequency', { type: 'select', options: ['Monthly', 'Quarterly', 'Half-yearly', 'Annual'] })}{T('subscription', 'replaceEvery', 'Default replacement interval (days)', { type: 'number' })}{T('subscription', 'setupFee', 'Default setup fee (₹)', { type: 'number' })}{T('subscription', 'status', 'Default status for new subscriptions', { type: 'select', options: ['Draft', 'Pending Approval', 'Active'] })}</div>}
      {tab === 'Devices' && <div className="grid2">{T('device', 'ownership', 'Default ownership type', { type: 'select', options: OWNERSHIP })}{T('device', 'maintenanceDays', 'Preventive maintenance interval (days)', { type: 'number' })}<Field label="Device categories" span={2}><Input value={s.device.categories.join(', ')} onChange={(e) => set('device', 'categories', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} disabled={ro} /></Field><Field label="Device models" span={2}><Input value={s.device.models.join(', ')} onChange={(e) => set('device', 'models', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} disabled={ro} /></Field></div>}
      {tab === 'Inventory' && <div className="grid2">{T('inventory', 'valuation', 'Stock valuation method', { type: 'select', options: ['Weighted average', 'FIFO'] })}{T('inventory', 'lowStock', 'Low-stock threshold', { type: 'select', options: ['Per-product minimum', '10 bottles', '20 bottles'] })}<Field label="Item types" span={2} hint="Comma-separated types shown in Stock and Purchases"><Input value={(s.inventory.itemTypes || itemTypes(db)).join(', ')} onChange={(e) => set('inventory', 'itemTypes', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} disabled={ro} /></Field><Field label="Product categories" span={2}><Input value={s.inventory.categories.join(', ')} onChange={(e) => set('inventory', 'categories', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} disabled={ro} /></Field></div>}
      {tab === 'Integrations' && <div className="integ">{[['Razorpay', 'Payment links, webhooks for automatic payment capture and verification.', 'card'], ['WhatsApp Cloud API', 'Invoice, reminder, receipt and service-visit templates.', 'msg'], ['Email provider', 'Invoice PDFs and statements by email.', 'mail'], ['Supabase', 'Postgres with org-level row security, Auth, Storage for photos and receipts.', 'shield'], ['Scheduled jobs', 'Server-side daily billing and service-job generation (Vercel cron / Supabase pg_cron).', 'clock']].map(([n, d, ic]) => <div className="loc row gap" key={n}><Icon n={ic} s={20} /><div className="grow"><b>{n}</b><div className="muted sm">{d}</div></div><Badge s="Not connected" tone="grey" /></div>)}<p className="muted sm">These are integration points only. In this prototype every payment, message and scheduled run is simulated locally.</p></div>}
    </Card>
  </>;
}

const AREAS = [['dashboard', 'Dashboard'], ['crm', 'CRM'], ['subscriptions', 'Subscriptions'], ['operations', 'Operations'], ['devices', 'Devices'], ['inventory', 'Inventory'], ['finance', 'Finance'], ['team', 'Team'], ['analytics', 'Analytics'], ['admin', 'Administration'], ['salary', 'Salary data']];
export function Roles() {
  const { db, act, can } = useApp(); const ro = !can('admin', 'full');
  return <>
    <PageHead title="Roles & permissions" sub="Controls navigation and actions. ‘Own’ means only records assigned to the user." />
    <Card pad={false}><div className="scroll"><table className="tbl"><thead><tr><th>Area</th>{ROLES.map((r) => <th key={r}>{r}<div className="muted sm">{db.employees.filter((e) => e.role === r).length} users</div></th>)}</tr></thead>
      <tbody>{AREAS.map(([k, l]) => <tr key={k}><td><b>{l}</b></td>{ROLES.map((r) => <td key={r}><select className={'inp inp-sm perm-' + db.roles[r][k]} disabled={ro || r === 'Owner / Super Admin'} value={db.roles[r][k]} aria-label={`${r} ${l}`} onChange={(e) => act((d) => { d.roles[r][k] = e.target.value; d.audit.unshift({ id: 'AL' + Date.now(), ts: `${TODAY} ${new Date().toTimeString().slice(0, 5)}`, user: find(d.employees, d.session.userId).name, action: 'Permission changed', entity: r, detail: `${l} → ${e.target.value}` }); }, 'Permission updated')}>{['none', 'own', 'view', 'full'].map((v) => <option key={v} value={v}>{v === 'none' ? 'No access' : v === 'own' ? 'Own only' : v === 'view' ? 'View' : 'Full'}</option>)}</select></td>)}</tr>)}</tbody></table></div></Card>
    <p className="muted sm">Try it: switch user to Vishnu Prasad (Field Technician) from the profile menu. Production enforces these rules with Supabase row-level security, not just the UI.</p>
  </>;
}
export function AuditLogs() {
  const { db } = useApp();
  return <>
    <PageHead title="Audit logs" sub="Who changed what and when. Finalised financial records are never edited silently." />
    <Card pad={false}><DataTable rows={db.audit} pageSize={20} searchKeys={['user', 'action', 'entity', 'detail']} filters={[{ key: 'user', label: 'User', options: [...new Set(db.audit.map((a) => a.user))] }, { key: 'action', label: 'Action', options: [...new Set(db.audit.map((a) => a.action))].sort() }]}
      columns={[{ key: 'ts', label: 'Time', render: (r) => <span className="nowrap">{r.ts}</span> }, { key: 'user', label: 'User' }, { key: 'action', label: 'Action', render: (r) => <b>{r.action}</b> }, { key: 'entity', label: 'Record' }, { key: 'detail', label: 'Detail', hideSm: true }]} initialSort={{ key: 'ts', dir: 'desc' }} /></Card>
  </>;
}

export const PAGES = { reports: Reports, analytics: Analytics, settings: Settings, roles: Roles, 'audit-logs': AuditLogs };

function LoginsPanel() {
  const { cloud, toast, confirm } = useApp(); const [d, setD] = useState(null); const [email, setEmail] = useState(''); const [err, setErr] = useState('');
  const load = () => cloud.auth.admins().then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const add = async () => { setErr(''); if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email'); try { await cloud.auth.invite(email); setEmail(''); toast('Invite added. They create a login with this email and get access.'); load(); } catch (e) { setErr(/duplicate/.test(e.message) ? 'Already invited' : e.message); } };
  return <div className="auth-form">
    <p className="muted sm" style={{ margin: 0 }}>Everyone listed here has full Super Admin access to all company data. To add someone, invite their email. They then open this app, choose “Create a login” with that email, confirm it, and sign in.</p>
    {!d ? <p className="muted">Loading…</p> : <table className="tbl"><thead><tr><th>Email</th><th>Status</th><th /></tr></thead><tbody>
      {d.admins.map((a) => <tr key={a.user_id}><td>{a.email}</td><td><Badge s="Active" tone="green" /></td><td className="num">{a.email === cloud.email ? <span className="muted sm">you</span> : <Btn sm v="ghost" onClick={async () => { if (await confirm({ title: `Remove ${a.email}?`, body: 'They will no longer be able to open the company data.', ok: 'Remove', danger: true })) { try { await cloud.auth.removeAdmin(a.user_id); load(); } catch (e) { toast(e.message, 'red'); } } }}>Remove</Btn>}</td></tr>)}
      {d.invites.map((i) => <tr key={i.email}><td>{i.email}</td><td><Badge s="Invited" tone="amber" /></td><td className="num"><Btn sm v="ghost" onClick={async () => { await cloud.auth.cancelInvite(i.email); load(); }}>Cancel</Btn></td></tr>)}
    </tbody></table>}
    <div className="row gap wrap"><Input type="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} style={{ maxWidth: 320 }} /><Btn v="primary" icon="plus" onClick={add}>Invite admin</Btn></div>
    {err && <span className="ferr">{err}</span>}
  </div>;
}
