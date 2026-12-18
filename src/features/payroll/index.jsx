'use client';
import React, { useState } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, PdfModal, Field, Num, DateIn, Select, Seg, Input, Empty, D, KV, FormModal } from '@/components/ui/index';
import { TODAY, inr, fmtDate, monthKey, monthLabel, monthEnd, sum, round2, uid } from '@/lib/domain/util';
import { find, audit } from '@/lib/domain/engine';
import { empName, empOpts, moneyOpts, fromMoney, moneyLabel } from '@/lib/domain/lookups';

export const advanceOutstanding = (db, eid) => round2(sum((db.advances || []).filter((a) => a.employeeId === eid), (a) => a.amount) - sum((db.payroll || []).filter((p) => p.status === 'Paid').flatMap((p) => p.lines.filter((l) => l.employeeId === eid)), (l) => l.advance || 0));
function draftRun(db, month) {
  const end = monthEnd(month + '-01');
  return { id: 'PR-' + month, month, status: 'Draft', paidOn: null, method: 'Bank', lines: db.employees.filter((e) => e.salary > 0 && e.status !== 'Inactive' && e.joined <= end).map((e) => {
    const att = db.attendance.filter((a) => a.employeeId === e.id && a.date.startsWith(month));
    const lopDays = att.filter((a) => a.status === 'Absent').length + Math.max(0, att.filter((a) => a.status === 'Leave').length - 1) + att.filter((a) => a.status === 'Half day').length * 0.5;
    const adv = (db.advances || []).filter((a) => a.employeeId === e.id); const rec = Math.min(advanceOutstanding(db, e.id), sum(adv, (a) => a.recoverPerMonth || a.amount));
    const lop = Math.round((e.salary / 30) * lopDays); return { employeeId: e.id, salary: e.salary, days: 30, lopDays, lop, bonus: 0, advance: rec, other: 0, net: e.salary - lop - rec }; }) };
}
const recalc = (l) => ({ ...l, lop: Math.round((l.salary / 30) * (l.lopDays || 0)), net: round2(l.salary - Math.round((l.salary / 30) * (l.lopDays || 0)) + (+l.bonus || 0) - (+l.advance || 0) - (+l.other || 0)) });

export function Payroll() {
  const { db, act, confirm } = useApp(); const runs = [...(db.payroll || [])].sort((a, b) => b.month.localeCompare(a.month));
  const cur = monthKey(TODAY); const [sel, setSel] = useState(runs[0]?.id); const [slip, setSlip] = useState(null); const [adv, setAdv] = useState(false); const [pay, setPay] = useState(null);
  const run = runs.find((r) => r.id === sel) || runs[0];
  const start = () => { const id = act((d) => { if (!d.payroll.some((r) => r.month === cur)) d.payroll.push(draftRun(d, cur)); return 'PR-' + cur; }, `Payroll draft for ${monthLabel(cur)} created from salaries, attendance and advances`); setSel(id); };
  const edit = (eid, k, v) => act((d) => { const r = find(d.payroll, run.id); r.lines = r.lines.map((l) => (l.employeeId === eid ? recalc({ ...l, [k]: v === '' ? 0 : +v }) : l)); });
  const T = (k) => round2(sum(run?.lines || [], (l) => l[k] || 0));
  const advRows = db.employees.map((e) => ({ id: e.id, name: e.name, out: advanceOutstanding(db, e.id) })).filter((r) => r.out > 0);
  return <>
    <PageHead title="Payroll" sub="Monthly salaries with loss-of-pay from attendance, bonuses, deductions and salary-advance recovery. Paid runs post to the books.">
      <Select options={runs.map((r) => ({ value: r.id, label: `${monthLabel(r.month)} · ${r.status}` }))} value={run?.id || ''} onChange={(e) => setSel(e.target.value)} />
      {!db.payroll.some((r) => r.month === cur) && <Btn v="primary" icon="plus" onClick={start}>Run {monthLabel(cur)} payroll</Btn>}
      <Btn icon="wallet" onClick={() => setAdv(true)}>Give salary advance</Btn></PageHead>
    {run ? <>
      <div className="kpis"><Kpi label={`Gross salaries · ${monthLabel(run.month)}`} value={inr(T('salary'))} sub={`${run.lines.length} staff`} /><Kpi label="Loss of pay" value={inr(T('lop'))} sub={`${sum(run.lines, (l) => l.lopDays || 0)} days`} /><Kpi label="Bonus / advance recovered" value={`${inr(T('bonus'))} / ${inr(T('advance'))}`} /><Kpi label="Net pay" value={inr(T('net'))} tone="teal" /><Kpi label="Status" value={run.status} sub={run.paidOn ? `paid ${fmtDate(run.paidOn)} by ${run.method}` : 'not paid yet'} tone={run.status === 'Paid' ? 'teal' : 'amber'} /></div>
      <Card pad={false} title={`${monthLabel(run.month)} payroll`} actions={run.status === 'Draft' && <><Btn sm v="ghost" onClick={async () => { if (await confirm({ title: 'Delete this draft?', body: 'You can run it again.', ok: 'Delete', danger: true })) { act((d) => { d.payroll = d.payroll.filter((r) => r.id !== run.id); }, 'Draft deleted'); setSel(undefined); } }}>Delete draft</Btn><Btn sm v="primary" icon="check" onClick={() => setPay({ date: TODAY, from: db.bankAccounts[0]?.id || 'Cash' })}>Mark salaries paid</Btn></>}>
        <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Employee</th><th className="num">Salary</th><th className="num">LOP days</th><th className="num">LOP</th><th className="num">Bonus</th><th className="num">Advance recovery</th><th className="num">Other deduction</th><th className="num">Net pay</th><th /></tr></thead><tbody>
          {run.lines.map((l) => { const e = find(db.employees, l.employeeId); const ed = run.status === 'Draft'; const cell = (k, w = 80) => ed ? <input className="inp inp-sm num" style={{ width: w }} type="number" value={l[k] ?? 0} onChange={(ev) => edit(l.employeeId, k, ev.target.value)} aria-label={k} /> : (k === 'lopDays' ? l[k] : inr(l[k] || 0));
            return <tr key={l.employeeId}><td><b>{e?.name}</b><div className="muted sm">{e?.role}</div></td><td className="num">{inr(l.salary)}</td><td className="num">{cell('lopDays', 64)}</td><td className="num">{inr(l.lop)}</td><td className="num">{cell('bonus')}</td><td className="num">{cell('advance')}</td><td className="num">{cell('other')}</td><td className="num"><b>{inr(l.net)}</b></td><td><Btn sm v="ghost" onClick={() => setSlip(l)}>Payslip</Btn></td></tr>; })}
          <tr className="pl-final"><td>Total</td><td className="num">{inr(T('salary'))}</td><td /><td className="num">{inr(T('lop'))}</td><td className="num">{inr(T('bonus'))}</td><td className="num">{inr(T('advance'))}</td><td className="num">{inr(T('other'))}</td><td className="num">{inr(T('net'))}</td><td /></tr>
        </tbody></table></div>
      </Card>
    </> : <Empty icon="user" title="No payroll yet" action={<Btn v="primary" onClick={start}>Run {monthLabel(cur)} payroll</Btn>} />}
    <Card title="Salary advances outstanding" pad={false}>{advRows.length ? <DataTable rows={advRows} hideSearch columns={[{ key: 'name', label: 'Employee' }, { key: 'out', label: 'Outstanding', num: true, render: (r) => inr(r.out) }]} /> : <Empty icon="check" title="No advances outstanding" />}</Card>
    {pay && <Modal open title={`Pay ${monthLabel(run.month)} salaries`} sub={`${inr(T('net'))} to ${run.lines.length} staff`} onClose={() => setPay(null)} footer={<><Btn onClick={() => setPay(null)}>Cancel</Btn><Btn v="primary" onClick={() => { act((d) => { const r = find(d.payroll, run.id); r.status = 'Paid'; r.paidOn = pay.date; Object.assign(r, fromMoney(pay.from)); audit(d, 'Payroll paid', r.id, `${inr(T('net'))} via ${moneyLabel(d, r.method, r.bankId)}`); }, 'Salaries paid and posted to the books'); setPay(null); }}>Mark paid</Btn></>}><Field label="Paid on"><DateIn value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field><Field label="Paid from"><Select options={moneyOpts(db)} value={pay.from} onChange={(e) => setPay({ ...pay, from: e.target.value })} /></Field></Modal>}
    {slip && <PdfModal open size="md" title={`Payslip · ${empName(db, slip.employeeId)} · ${monthLabel(run.month)}`} sub={monthLabel(run.month)} onClose={() => setSlip(null)}><b>{db.settings.company.legal}</b><p className="muted sm">{db.settings.company.address}</p><h3 style={{ margin: '12px 0' }}>Salary slip · {monthLabel(run.month)}</h3><KV items={[['Employee', `${empName(db, slip.employeeId)} (${slip.employeeId})`], ['Role', find(db.employees, slip.employeeId)?.role], ['Monthly salary', inr(slip.salary)], ['Loss of pay', `${slip.lopDays || 0} days · −${inr(slip.lop)}`], ['Bonus', inr(slip.bonus || 0)], ['Advance recovered', `−${inr(slip.advance || 0)}`], ['Other deductions', `−${inr(slip.other || 0)}`], ['Net pay', <b key="k712">{inr(slip.net)}</b>], ['Status', run.status === 'Paid' ? `Paid ${fmtDate(run.paidOn)} by ${run.method}` : 'Not paid']]} /></PdfModal>}
    {adv && <FormModal title="Give salary advance" sub="Recovered from salary in the next payroll runs." initial={{ date: TODAY, method: 'Cash', recoverPerMonth: '' }} onClose={() => setAdv(false)} fields={[{ k: 'employeeId', label: 'Employee', type: 'select', options: empOpts(db.employees.filter((e) => e.salary > 0)), req: true }, { k: 'amount', label: 'Amount (₹)', type: 'number', req: true, min: 1 }, { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'method', label: 'Paid from', type: 'select', options: moneyOpts(db) }, { k: 'recoverPerMonth', label: 'Recover per month (₹)', type: 'number', hint: 'Leave blank to recover in full next month' }, { k: 'reason', label: 'Reason' }]}
      onSave={(v) => act((d) => { d.advances = d.advances || []; d.advances.push({ ...v, ...fromMoney(v.method), id: uid('ADV-', d.advances, 3), amount: +v.amount, recoverPerMonth: +v.recoverPerMonth || +v.amount }); audit(d, 'Salary advance', v.employeeId, inr(v.amount)); }, 'Advance recorded and posted to the books')} />}
  </>;
}
export const PAGES = { payroll: Payroll };
