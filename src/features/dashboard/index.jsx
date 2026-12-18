'use client';
import React, { useMemo } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, Empty, BarChart, Legend } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addDays, addMonths, monthKey, monthShort, monthStart, monthEnd, diffDays, sum } from '@/lib/domain/util';
import { invBalance, customerOutstanding, OPEN_JOB } from '@/lib/domain/engine';
import { custName, empName, locName } from '@/lib/domain/lookups';
import { buildJournal, balances, profitAndLoss, isCashAcc } from '@/lib/domain/accounts';
import { poDue } from '@/features/stock/index';

export function Home() {
  const { db, go, open } = useApp();
  const J = useMemo(() => buildJournal(db), [db]); const bal = balances(J, '0000', TODAY);
  const ms = monthStart(TODAY), me = monthEnd(TODAY); const lm = addMonths(ms, -1);
  const visits = db.jobs.filter((j) => (j.type === 'Renewal' || j.type === 'Installation') && !['Failed Visit', 'Cancelled'].includes(j.status));
  const month = visits.filter((j) => j.dueDate >= ms && j.dueDate <= me); const done = month.filter((j) => j.status === 'Completed');
  const overdue = visits.filter((j) => OPEN_JOB.includes(j.status) && j.dueDate < TODAY).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const soon = visits.filter((j) => OPEN_JOB.includes(j.status) && j.dueDate >= TODAY && j.dueDate <= addDays(TODAY, 7)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const collected = sum(db.payments.filter((p) => p.status === 'Verified' && p.date >= ms), (p) => p.amount);
  const dues = db.customers.map((c) => ({ c, v: customerOutstanding(db, c.id) })).filter((x) => x.v > 0.5).sort((a, b) => b.v - a.v);
  const low = db.products.filter((p) => p.stock <= p.min);
  const pl = profitAndLoss(J, lm, addDays(ms, -1));
  const mons = [-2, -1, 0].map((k) => monthKey(addMonths(ms, k)));
  const billed = mons.map((m) => sum(db.invoices.filter((i) => i.state === 'final' && monthKey(i.date) === m), (i) => i.total));
  const coll = mons.map((m) => sum(db.payments.filter((p) => p.status === 'Verified' && monthKey(p.date) === m), (p) => p.amount));
  const Row = ({ j, right }) => <li className="clickable" onClick={() => open('job', j.id)}><div className="meta"><b>{custName(db, j.customerId)}</b><span>{locName(db, j.customerId, j.locationId)} · {j.type === 'Installation' ? 'installation · ' : ''}{empName(db, j.employeeId)}</span></div>{right}</li>;
  return <>
    <PageHead title={`Today · ${fmtDate(TODAY)}`} sub="What needs doing, what came in, and what is owed." />
    <div className="kpis">
      <Kpi icon="refresh" label={`Renewals · ${monthShort(monthKey(TODAY))}`} value={`${done.length} / ${month.length}`} sub={`${month.length - done.length} places not done yet`} onClick={() => go('renewals')} />
      <Kpi icon="alert" label="Overdue renewals" value={overdue.length} sub={overdue.length ? `oldest ${diffDays(TODAY, overdue[0].dueDate)} days late` : 'none'} tone={overdue.length ? 'red' : undefined} onClick={() => go('renewals')} />
      <Kpi icon="wallet" label="Collected this month" value={inr(collected)} onClick={() => go('payments')} />
      <Kpi icon="receipt" label="Customers owe us" value={inr(sum(dues, (x) => x.v))} sub={`${dues.length} customers`} tone="amber" onClick={() => go('outstanding')} />
      <Kpi icon="cart" label="We owe suppliers" value={inr(sum(db.pos, poDue))} onClick={() => go('purchase-orders')} />
      <Kpi icon="book" label="Cash + bank" value={inr(Object.entries(bal).filter(([k]) => isCashAcc(k)).reduce((a, [, v]) => a + v, 0))} sub={`cash ${inr(bal['1000'] || 0)}`} onClick={() => go('cash-bank')} />
      <Kpi icon="trend" label={`Profit · ${monthShort(monthKey(lm))}`} value={inr(pl.profit)} sub={`on ${inr(pl.net)} sales`} tone={pl.profit < 0 ? 'red' : 'teal'} onClick={() => go('profit-loss')} />
      <Kpi icon="package" label="Low stock" value={low.length} sub={low.map((p) => p.name).slice(0, 2).join(', ') || 'all fine'} tone={low.length ? 'red' : undefined} onClick={() => go('bottle-inventory')} />
    </div>
    <div className="grid-3">
      <Card title={`Overdue · ${overdue.length}`} pad={false} actions={<Btn sm v="ghost" onClick={() => go('renewals')}>All</Btn>}>{overdue.length ? <ul className="list">{overdue.slice(0, 8).map((j) => <Row key={j.id} j={j} right={<Badge s={`${diffDays(TODAY, j.dueDate)}d late`} tone="red" />} />)}</ul> : <Empty icon="check" title="Nothing overdue" />}</Card>
      <Card title="Due in the next 7 days" pad={false} actions={<Btn sm v="ghost" onClick={() => go('renewals')}>All</Btn>}>{soon.length ? <ul className="list">{soon.slice(0, 8).map((j) => <Row key={j.id} j={j} right={<span className="muted sm nowrap">{j.dueDate === TODAY ? 'today' : fmtShort(j.dueDate)}</span>} />)}</ul> : <Empty title="Nothing due" />}</Card>
      <Card title="Customers who owe" pad={false} actions={<Btn sm v="ghost" onClick={() => go('outstanding')}>All</Btn>}>{dues.length ? <ul className="list">{dues.slice(0, 8).map(({ c, v }) => <li key={c.id} className="clickable" onClick={() => open('customer', c.id)}><div className="meta"><b>{c.name}</b><span>{c.phone}</span></div><b className="num">{inr(v)}</b></li>)}</ul> : <Empty icon="check" title="No dues" />}</Card>
    </div>
    <div className="grid-2-1">
      <Card title="Billed vs collected"><Legend items={[{ label: 'Billed' }, { label: 'Collected' }]} /><BarChart labels={mons.map((m) => monthShort(m) + (m === monthKey(TODAY) ? ' (so far)' : ''))} series={[{ name: 'Billed', data: billed }, { name: 'Collected', data: coll }]} money height={200} /></Card>
      <Card title="Low stock" pad={false} actions={<Btn sm v="ghost" onClick={() => go('purchase-orders', { new: true })}>Buy</Btn>}>{low.length ? <ul className="list">{low.map((p) => <li key={p.id}><div className="meta"><b>{p.name}</b><span>{p.type} · minimum {p.min}</span></div><Badge s={`${p.stock} left`} tone="red" /></li>)}</ul> : <Empty icon="check" title="Stock is fine" />}</Card>
    </div>
  </>;
}
