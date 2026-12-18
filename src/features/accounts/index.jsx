'use client';
import React, { useState, useMemo } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Seg, Empty, D, Icon, BarChart, Legend } from '@/components/ui/index';
import { TODAY, inr, fmtDate, addMonths, monthEnd, monthKey, monthLabel, monthShort, monthStart, sum, round2, groupBy } from '@/lib/domain/util';
import { find, custState, STATES } from '@/lib/domain/engine';
import { buildJournal, balances, profitAndLoss, COA, ACC, isCashAcc } from '@/lib/domain/accounts';
import { custName } from '@/lib/domain/lookups';

const useBooks = () => { const { db } = useApp(); return useMemo(() => buildJournal(db), [db]); };
const months = (db) => { const out = []; for (let m = db.books.start; m <= TODAY; m = addMonths(m, 1)) out.push(monthKey(m)); return out; };
const periodOf = (m) => [m + '-01', monthEnd(m + '-01') > TODAY ? TODAY : monthEnd(m + '-01')];
const Amt = ({ v, b, neg }) => <span className={'num' + (v < 0 ? ' t-red' : '')}>{b ? <b>{inr(v)}</b> : inr(v)}</span>;
function Booknote() {
  const { db, go } = useApp(); const decBilled = db.invoices.some((i) => i.date >= monthStart(TODAY));
  return <div className="alert a-blue mb"><Icon n="book" /><div><b>Books start {fmtDate(db.books.start)} (system go-live)</b>Opening balances are sample figures. Statements are built from invoices, verified payments, approved expenses, purchases, stock usage, payroll and depreciation. Revenue is booked when each installation or renewal visit is completed · <a onClick={() => go('renewals')}>see renewals</a>.</div></div>;
}
function Export({ title, rows, onClose }) {
  const { toast } = useApp(); const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
  return <Modal open size="lg" title={`Export · ${title}`} sub="Download is simulated in this sandbox; copy the CSV into Excel or Tally." onClose={onClose} footer={<><Btn icon="copy" onClick={() => navigator.clipboard?.writeText(csv).then(() => toast('CSV copied'), () => toast('Copy blocked', 'red'))}>Copy CSV</Btn><Btn onClick={onClose}>Close</Btn></>}><pre className="csv">{csv}</pre></Modal>;
}

// ======================= Profit & loss =======================
export function ProfitLoss() {
  const { db } = useApp(); const J = useBooks(); const ms = months(db); const [exp, setExp] = useState(false);
  const cols = [...ms.map((m) => ({ label: monthEnd(m + '-01') > TODAY ? `${monthShort(m)} (to date)` : monthLabel(m), p: profitAndLoss(J, ...periodOf(m)) })), { label: 'Total to date', p: profitAndLoss(J, db.books.start, TODAY), total: true }];
  const row = (label, f, o = {}) => <tr className={o.cls}><td>{o.indent ? <span className="ind">{label}</span> : label}</td>{cols.map((c, i) => { const v = f(c.p); return <td key={i} className={'num' + (c.total ? ' pl-tot' : '')}>{o.pct ? (v === null ? '—' : v + '%') : o.b ? <b className={v < 0 ? 't-red' : ''}>{inr(v)}</b> : <span className={v < 0 ? 't-red' : ''}>{inr(v)}</span>}</td>; })}</tr>;
  const T = cols[cols.length - 1].p; const last = cols[cols.length - 3]?.p || T;
  const csv = [['Line', ...cols.map((c) => c.label)], ...[['Net revenue', (p) => p.net], ['Fragrance bottles consumed', (p) => p.cogs], ['Gross profit', (p) => p.gp], ['Operating expenses', (p) => p.opexTotal], ['EBITDA', (p) => p.ebitda], ['Depreciation', (p) => p.dep], ['Net profit before tax', (p) => p.profit]].map(([l, f]) => [l, ...cols.map((c) => f(c.p))])];
  return <>
    <PageHead title="Profit & loss" sub="Statement of profit and loss by month (before income tax)."><Btn icon="download" onClick={() => setExp(true)}>Export</Btn></PageHead>
    <Booknote />
    <div className="kpis"><Kpi label="Net revenue to date" value={inr(T.net)} tone="teal" /><Kpi label="Gross margin" value={T.net ? Math.round((T.gp / T.net) * 100) + '%' : '—'} sub="after bottle cost" /><Kpi label={`Net profit · ${cols[cols.length - 3]?.label || ''}`} value={inr(last.profit)} tone={last.profit < 0 ? 'red' : 'teal'} /><Kpi label="Net profit to date" value={inr(T.profit)} tone={T.profit < 0 ? 'red' : 'teal'} /><Kpi label="Payroll share of revenue" value={T.net ? Math.round(((T.opex.find((o) => o[0] === '6000')[1]) / T.net) * 100) + '%' : '—'} tone="amber" /></div>
    <Card pad={false}><div className="scroll"><table className="tbl pl"><thead><tr><th>Particulars</th>{cols.map((c) => <th key={c.label} className="num">{c.label}</th>)}</tr></thead><tbody>
      <tr className="pl-h"><td colSpan={cols.length + 1}>Revenue from operations</td></tr>
      {T.revenue.map(([code]) => row(ACC[code].name, (p) => p.revenue.find((r) => r[0] === code)[1], { indent: true }))}
      {row('Less: discounts allowed', (p) => p.less[0][1], { indent: true })}{row('Less: credit notes', (p) => p.less[1][1], { indent: true })}
      {row('Net revenue', (p) => p.net, { b: true, cls: 'pl-sum' })}
      <tr className="pl-h"><td colSpan={cols.length + 1}>Cost of services</td></tr>
      {T.cogsLines.map(([code]) => row(ACC[code].name, (p) => p.cogsLines.find((r) => r[0] === code)[1], { indent: true }))}{row('Total cost of services', (p) => p.cogs, { b: true })}
      {row('Gross profit', (p) => p.gp, { b: true, cls: 'pl-sum' })}{row('Gross margin', (p) => (p.net ? Math.round((p.gp / p.net) * 100) : null), { pct: true, indent: true })}
      <tr className="pl-h"><td colSpan={cols.length + 1}>Operating expenses</td></tr>
      {T.opex.map(([code]) => row(ACC[code].name, (p) => p.opex.find((r) => r[0] === code)[1], { indent: true }))}
      {row('Total operating expenses', (p) => p.opexTotal, { b: true })}
      {row('Other income (stock adjustments)', (p) => p.other, { indent: true })}
      {row('EBITDA', (p) => p.ebitda, { b: true, cls: 'pl-sum' })}
      {row('Depreciation on devices', (p) => p.dep, { indent: true })}
      {row('Net profit / (loss) before tax', (p) => p.profit, { b: true, cls: 'pl-final' })}
    </tbody></table></div></Card>
    <p className="muted sm">Salaries and depreciation post at each month end, so the current month shows them only after it closes. Revenue is recognised when the invoice is raised.</p>
    {exp && <Export title="Profit & loss" rows={csv} onClose={() => setExp(false)} />}
  </>;
}

// ======================= Balance sheet =======================
export function BalanceSheet() {
  const { db } = useApp(); const J = useBooks(); const ms = months(db);
  const dates = [...ms.filter((m) => monthEnd(m + '-01') < TODAY).map((m) => ({ value: monthEnd(m + '-01'), label: `31 ${monthShort(m)}`.replace('31 Nov', '30 Nov').replace('31 Sep', '30 Sep') })), { value: TODAY, label: `Today (${fmtDate(TODAY)})` }];
  const [asOf, setAsOf] = useState(TODAY); const [exp, setExp] = useState(false);
  const cmp = dates[Math.max(0, dates.findIndex((d) => d.value === asOf) - 1)]?.value;
  const bs = (date) => { const b = balances(J, '0000', date); const pl = profitAndLoss(J, db.books.start, date).profit; return { b, pl }; };
  const A = bs(asOf); const P = cmp && cmp !== asOf ? bs(cmp) : null;
  const val = (x, code) => (ACC[code].type === 'asset' ? x.b[code] : -x.b[code]);
  const line = (label, f, o = {}) => <tr className={o.cls}><td>{o.indent ? <span className="ind">{label}</span> : label}</td><td className="num">{o.b ? <b>{inr(f(A))}</b> : inr(f(A))}</td>{P && <td className="num muted">{inr(f(P))}</td>}</tr>;
  const group = (g) => COA.filter((a) => a.group === g);
  const tot = (x, g) => round2(sum(group(g), (a) => val(x, a.code)));
  const assets = (x) => round2(tot(x, 'Current assets') + tot(x, 'Fixed assets'));
  const liab = (x) => tot(x, 'Current liabilities'); const equity = (x) => round2(-x.b['3000'] + x.pl);
  const diff = round2(assets(A) - liab(A) - equity(A));
  const rows = [['Particulars', fmtDate(asOf)], ...COA.filter((a) => ['asset', 'liability'].includes(a.type)).map((a) => [a.name, val(A, a.code)]), ['Total assets', assets(A)], ['Total liabilities', liab(A)], ["Owner's capital", -A.b['3000']], ['Profit / (loss) since books start', A.pl], ['Total equity', equity(A)]];
  return <>
    <PageHead title="Balance sheet" sub="Assets, liabilities and equity at a date."><Seg options={dates} value={asOf} onChange={setAsOf} /><Btn icon="download" onClick={() => setExp(true)}>Export</Btn></PageHead>
    <Booknote />
    <div className="kpis"><Kpi label="Total assets" value={inr(assets(A))} /><Kpi label="Total liabilities" value={inr(liab(A))} /><Kpi label="Net worth (equity)" value={inr(equity(A))} tone="teal" /><Kpi label="Cash & bank" value={inr(sum(COA.filter((a) => isCashAcc(a.code)), (a) => val(A, a.code)))} /><Kpi label="Check" value={Math.abs(diff) < 1 ? 'Balanced' : inr(diff)} tone={Math.abs(diff) < 1 ? 'teal' : 'red'} sub="assets = liabilities + equity" /></div>
    <div className="grid-2">
      <Card title="Assets" pad={false}><table className="tbl pl"><thead><tr><th /><th className="num">{fmtDate(asOf)}</th>{P && <th className="num">{fmtDate(cmp)}</th>}</tr></thead><tbody>
        <tr className="pl-h"><td colSpan="3">Current assets</td></tr>{group('Current assets').map((a) => line(a.name, (x) => val(x, a.code), { indent: true }))}{line('Total current assets', (x) => tot(x, 'Current assets'), { b: true, cls: 'pl-sum' })}
        <tr className="pl-h"><td colSpan="3">Fixed assets</td></tr>{group('Fixed assets').map((a) => line(a.name, (x) => val(x, a.code), { indent: true }))}{line('Net fixed assets', (x) => tot(x, 'Fixed assets'), { b: true, cls: 'pl-sum' })}
        {line('Total assets', assets, { b: true, cls: 'pl-final' })}
      </tbody></table></Card>
      <Card title="Liabilities & equity" pad={false}><table className="tbl pl"><thead><tr><th /><th className="num">{fmtDate(asOf)}</th>{P && <th className="num">{fmtDate(cmp)}</th>}</tr></thead><tbody>
        <tr className="pl-h"><td colSpan="3">Current liabilities</td></tr>{group('Current liabilities').map((a) => line(a.name, (x) => val(x, a.code), { indent: true }))}{line('Total liabilities', liab, { b: true, cls: 'pl-sum' })}
        <tr className="pl-h"><td colSpan="3">Equity</td></tr>{line("Owner's capital & reserves (opening)", (x) => -x.b['3000'], { indent: true })}{line('Profit / (loss) since books start', (x) => x.pl, { indent: true })}{line('Total equity', equity, { b: true, cls: 'pl-sum' })}
        {line('Total liabilities & equity', (x) => round2(liab(x) + equity(x)), { b: true, cls: 'pl-final' })}
      </tbody></table></Card>
    </div>
    <p className="muted sm">GST input credit is set off against output GST when each month's GSTR-3B is paid on the 20th. Devices are depreciated straight-line over 36 months.</p>
    {exp && <Export title="Balance sheet" rows={rows} onClose={() => setExp(false)} />}
  </>;
}

// ======================= Cash flow =======================
const CF = [['Receipt', 'Customer receipts'], ['Refund', 'Refunds to customers'], ['Payroll', 'Salaries paid'], ['Expense', 'Operating expenses paid'], ['Supplier payment', 'Supplier payments'], ['GST payment', 'GST paid to government'], ['Asset purchase', 'Devices purchased']];
export function CashFlow() {
  const { db, open } = useApp(); const J = useBooks(); const ms = months(db); const [exp, setExp] = useState(false);
  const cash = (j) => sum(j.lines.filter((l) => isCashAcc(l.acc)), (l) => l.dr - l.cr);
  const cols = ms.map((m) => { const [f, t] = periodOf(m); const ent = J.filter((j) => j.date >= f && j.date <= t && j.type !== 'Opening'); const openBal = round2(sum(J.filter((j) => j.type === 'Opening' || j.date < f), cash)); const flows = Object.fromEntries(CF.map(([k]) => [k, round2(sum(ent.filter((j) => j.type === k), cash))])); const net = round2(sum(Object.values(flows))); return { m, label: t === TODAY && monthEnd(f) > TODAY ? `${monthShort(m)} (to date)` : monthLabel(m), openBal, flows, net, close: round2(openBal + net) }; });
  const recent = J.filter((j) => j.type !== 'Opening' && cash(j) !== 0).slice(-40).reverse();
  const rows = [['Line', ...cols.map((c) => c.label)], ['Opening cash & bank', ...cols.map((c) => c.openBal)], ...CF.map(([k, l]) => [l, ...cols.map((c) => c.flows[k])]), ['Net cash flow', ...cols.map((c) => c.net)], ['Closing cash & bank', ...cols.map((c) => c.close)]];
  return <>
    <PageHead title="Cash flow" sub="Money in and out of cash and bank, by month."><Btn icon="download" onClick={() => setExp(true)}>Export</Btn></PageHead>
    <Booknote />
    <div className="grid-2-1">
      <Card pad={false}><div className="scroll"><table className="tbl pl"><thead><tr><th>Particulars</th>{cols.map((c) => <th key={c.m} className="num">{c.label}</th>)}</tr></thead><tbody>
        <tr className="pl-sum"><td>Opening cash & bank</td>{cols.map((c) => <td key={c.m} className="num"><b>{inr(c.openBal)}</b></td>)}</tr>
        {CF.map(([k, l]) => <tr key={k}><td><span className="ind">{l}</span></td>{cols.map((c) => <td key={c.m} className={'num' + (c.flows[k] < 0 ? ' t-red' : '')}>{c.flows[k] ? inr(c.flows[k]) : '—'}</td>)}</tr>)}
        <tr className="pl-sum"><td>Net cash flow</td>{cols.map((c) => <td key={c.m} className={'num' + (c.net < 0 ? ' t-red' : '')}><b>{inr(c.net)}</b></td>)}</tr>
        <tr className="pl-final"><td>Closing cash & bank</td>{cols.map((c) => <td key={c.m} className="num"><b>{inr(c.close)}</b></td>)}</tr>
      </tbody></table></div></Card>
      <Card title="Cash in vs cash out"><Legend items={[{ label: 'In' }, { label: 'Out', color: 'var(--c5)' }]} /><BarChart labels={cols.map((c) => monthShort(c.m))} series={[{ name: 'In', data: cols.map((c) => sum(Object.values(c.flows).filter((v) => v > 0))) }, { name: 'Out', data: cols.map((c) => -sum(Object.values(c.flows).filter((v) => v < 0))), color: 'var(--c5)' }]} money height={220} /></Card>
    </div>
    <Card title="Recent cash & bank movements" pad={false}><DataTable rows={recent.map((j, i) => ({ ...j, id: j.ref + i, amt: cash(j) }))} pageSize={10} searchKeys={['ref', 'desc', 'type']} initialSort={{ key: 'date', dir: 'desc' }}
      onRow={(r) => (r.ref.startsWith('INV') ? open('invoice', r.ref) : r.ref.startsWith('PAY-') && !r.ref.endsWith('-R') && find(db.payments, r.ref) ? open('payment', r.ref) : null)}
      columns={[{ key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'ref', label: 'Ref' }, { key: 'type', label: 'Type' }, { key: 'desc', label: 'Details', hideSm: true }, { key: 'amt', label: 'Amount', num: true, render: (r) => <span className={r.amt < 0 ? 't-red' : ''}>{inr(r.amt)}</span> }]} /></Card>
    {exp && <Export title="Cash flow" rows={rows} onClose={() => setExp(false)} />}
  </>;
}
const prevDay = (d) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };

// ======================= GST =======================
export function GstSummary() {
  const { db, open } = useApp(); const J = useBooks(); const ms = months(db); const [m, setM] = useState(ms[ms.length - 2] || ms[0]); const [exp, setExp] = useState(false);
  const summary = ms.map((mm) => { const [f, t] = [mm + '-01', monthEnd(mm + '-01')]; const ent = J.filter((j) => j.date >= f && j.date <= t && j.type !== 'GST payment'); const out = round2(sum(ent.flatMap((j) => j.lines.filter((l) => l.acc === '2100')), (l) => l.cr - l.dr)); const inp = round2(sum(ent.flatMap((j) => j.lines.filter((l) => l.acc === '1300')), (l) => l.dr - l.cr)); const paid = J.find((j) => j.ref === 'GST-' + mm); const due = prevDay(addMonths(f, 1).slice(0, 8) + '21'); return { mm, out, inp, net: round2(out - inp), paid, due }; });
  const [f, t] = [m + '-01', monthEnd(m + '-01')];
  const reg = db.invoices.filter((i) => i.state === 'final' && !i.isOpening && i.date >= f && i.date <= t).map((i) => { const c = find(db.customers, i.customerId); const ig = i.taxType === 'IGST'; return { ...i, cname: c.name, gstin: c.gstin, kind: c.gstin ? 'B2B' : 'B2C', pos: custState(c), taxable: round2(i.subtotal - i.discount), cgst: ig ? 0 : round2(i.tax / 2), sgst: ig ? 0 : round2(i.tax / 2), igst: ig ? i.tax : 0 }; });
  const S = summary.find((x) => x.mm === m);
  const rows = [['Invoice', 'Date', 'Customer', 'GSTIN', 'Type', 'Place of supply', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'], ...reg.map((r) => [r.number, r.date, r.cname, r.gstin || '', r.kind, r.pos, r.taxable, r.cgst, r.sgst, r.igst, r.total])];
  const tt = (k) => round2(sum(reg, (r) => r[k]));
  const homeState = STATES[db.settings.company.stateCode || '29'] || 'home state';
  return <>
    <PageHead title="GST summary" sub={`Output GST on invoices, input credit on purchases, and what is payable each month (CGST + SGST within ${homeState}, IGST for other states).`}><Seg options={ms.map((x) => ({ value: x, label: monthShort(x) }))} value={m} onChange={setM} /><Btn icon="download" onClick={() => setExp(true)}>Export GSTR-1 data</Btn></PageHead>
    <div className="kpis"><Kpi label={`Output GST · ${monthLabel(m)}`} value={inr(S.out)} /><Kpi label="CGST / SGST / IGST" value={`${inr(tt('cgst'))} / ${inr(tt('sgst'))} / ${inr(tt('igst'))}`} sub="on this month's bills" /><Kpi label="Input tax credit" value={inr(S.inp)} /><Kpi label="Net payable" value={inr(S.net)} tone="amber" /><Kpi label="Status" value={S.paid ? 'Paid' : S.due <= TODAY ? 'Overdue' : 'Due'} sub={S.paid ? `on ${fmtDate(S.paid.date)}` : `by ${fmtDate(S.due)}`} tone={S.paid ? 'teal' : S.due <= TODAY ? 'red' : undefined} /></div>
    <Card title="Monthly GST position" pad={false}><div className="scroll"><table className="tbl"><thead><tr><th>Month</th><th className="num">Output GST</th><th className="num">Input credit</th><th className="num">Net payable</th><th>GSTR-3B due</th><th>Status</th></tr></thead><tbody>{summary.map((x) => <tr key={x.mm} className="clickable" onClick={() => setM(x.mm)}><td><b>{monthLabel(x.mm)}</b></td><td className="num">{inr(x.out)}</td><td className="num">{inr(x.inp)}</td><td className="num"><b>{inr(x.net)}</b></td><td><D d={x.due} /></td><td>{x.paid ? <Badge s="Paid" /> : x.due <= TODAY ? <Badge s="Overdue" /> : <Badge s={monthEnd(x.mm + '-01') >= TODAY ? 'Month open' : 'Due'} tone="amber" />}</td></tr>)}</tbody></table></div></Card>
    <Card title={`Outward supplies register · ${monthLabel(m)}`} sub={`${reg.filter((r) => r.kind === 'B2B').length} B2B · ${reg.filter((r) => r.kind === 'B2C').length} B2C invoices`} pad={false}><DataTable rows={reg} onRow={(r) => open('invoice', r.id)} searchKeys={['number', 'cname', 'gstin']} filters={[{ key: 'kind', label: 'Type', options: ['B2B', 'B2C'] }]}
      columns={[{ key: 'number', label: 'Invoice', render: (r) => <b>{r.number}</b> }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} />, hideSm: true }, { key: 'cname', label: 'Customer', render: (r) => <>{r.cname}<div className="muted sm">{r.gstin || 'Unregistered'}</div></> }, { key: 'kind', label: 'Type' }, { key: 'taxable', label: 'Taxable', num: true, render: (r) => inr(r.taxable, 2) }, { key: 'cgst', label: 'CGST', num: true, render: (r) => inr(r.cgst, 2) }, { key: 'sgst', label: 'SGST', num: true, render: (r) => inr(r.sgst, 2) }, { key: 'igst', label: 'IGST', num: true, render: (r) => (r.igst ? inr(r.igst, 2) : '—') }, { key: 'total', label: 'Total', num: true, render: (r) => inr(r.total, 2) }]} /></Card>
    <p className="muted sm">Purchases are assumed to carry 18% GST with full input credit. Filing to the GST portal is not connected.</p>
    {exp && <Export title={`GSTR-1 · ${monthLabel(m)}`} rows={rows} onClose={() => setExp(false)} />}
  </>;
}

// ======================= Trial balance & journal =======================
export function Journal() {
  const { db, open } = useApp(); const J = useBooks(); const [tab, setTab] = useState('Trial balance'); const [exp, setExp] = useState(false);
  const b = balances(J, '0000', TODAY); const dr = round2(sum(Object.values(b).filter((v) => v > 0))); const cr = round2(-sum(Object.values(b).filter((v) => v < 0)));
  const rows = J.map((j, i) => ({ ...j, id: j.ref + '·' + i, amt: sum(j.lines, (l) => l.dr), accs: j.lines.map((l) => ACC[l.acc].name).join(' / ') }));
  const go = (r) => { if (r.ref.startsWith('INV')) open('invoice', r.ref); else if (find(db.payments, r.ref)) open('payment', r.ref); };
  return <>
    <PageHead title="Trial balance & journal" sub="Every posting behind the statements, ready for your accountant."><Seg options={['Trial balance', 'Journal']} value={tab} onChange={setTab} /><Btn icon="download" onClick={() => setExp(true)}>Export</Btn></PageHead>
    {tab === 'Trial balance' ? <>
      <div className="kpis kpis-sm"><Kpi label="Total debits" value={inr(dr, 2)} /><Kpi label="Total credits" value={inr(cr, 2)} /><Kpi label="Difference" value={Math.abs(dr - cr) < 0.01 ? 'Nil · balanced' : inr(dr - cr, 2)} tone={Math.abs(dr - cr) < 0.01 ? 'teal' : 'red'} /><Kpi label="Journal entries" value={J.length} /></div>
      <Card pad={false}><div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Code</th><th>Account</th><th>Group</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead><tbody>{COA.filter((a) => b[a.code]).map((a) => <tr key={a.code}><td>{a.code}</td><td>{a.name}</td><td className="muted">{a.group}</td><td className="num">{b[a.code] > 0 ? inr(b[a.code], 2) : ''}</td><td className="num">{b[a.code] < 0 ? inr(-b[a.code], 2) : ''}</td></tr>)}<tr className="pl-final"><td colSpan="3">Total</td><td className="num">{inr(dr, 2)}</td><td className="num">{inr(cr, 2)}</td></tr></tbody></table></div></Card>
    </> : <Card pad={false}><DataTable rows={rows} pageSize={15} onRow={go} searchKeys={['ref', 'desc', 'type', 'accs']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'type', label: 'Type', options: [...new Set(J.map((j) => j.type))] }]}
      columns={[{ key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'ref', label: 'Ref', render: (r) => <b>{r.ref}</b> }, { key: 'type', label: 'Type' }, { key: 'desc', label: 'Narration', hideSm: true }, { key: 'lines', label: 'Postings', nosort: true, render: (r) => <div className="jl">{r.lines.map((l, i) => <span key={i}><em>{l.dr ? 'Dr' : 'Cr'}</em> {ACC[l.acc].name} <b>{inr(l.dr || l.cr, 2)}</b></span>)}</div> }]} /></Card>}
    {exp && <Export title={tab} rows={tab === 'Trial balance' ? [['Code', 'Account', 'Debit', 'Credit'], ...COA.filter((a) => b[a.code]).map((a) => [a.code, a.name, b[a.code] > 0 ? b[a.code] : '', b[a.code] < 0 ? -b[a.code] : ''])] : [['Date', 'Ref', 'Type', 'Account', 'Debit', 'Credit'], ...J.flatMap((j) => j.lines.map((l) => [j.date, j.ref, j.type, ACC[l.acc].name, l.dr, l.cr]))]} onClose={() => setExp(false)} />}
  </>;
}

export const PAGES = { 'profit-loss': ProfitLoss, 'balance-sheet': BalanceSheet, 'cash-flow': CashFlow, gst: GstSummary, journal: Journal };
