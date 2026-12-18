'use client';
import React, { useState } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Drawer, Field, Select, Tabs, Seg, KV, Empty, D, Icon, Menu, FormModal, Avatar, BarChart, Legend } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addDays, sum, uid, weekday, diffDays } from '@/lib/domain/util';
import { find, audit, OPEN_JOB } from '@/lib/domain/engine';
import { custName, empName, locName, locOf, prodName, empOpts, ROLES } from '@/lib/domain/lookups';
import { ExpenseForm } from '@/features/finance/index';

export function Employees() {
  const { db, act, can, open } = useApp(); const [m, setM] = useState(null); const [view, setView] = useState(null);
  const sal = can('salary', 'view');
  const rows = db.employees.map((e) => ({ ...e, open: db.jobs.filter((j) => j.employeeId === e.id && OPEN_JOB.includes(j.status)).length, tasks: db.tasks.filter((t) => t.assignee === e.id && t.status !== 'Done').length }));
  const v = view && find(db.employees, view);
  return <>
    <PageHead title="Employees" sub={`${rows.filter((r) => r.status === 'Active').length} active team members`}>{can('team', 'full') && <Btn v="primary" icon="plus" onClick={() => setM({})}>Add employee</Btn>}</PageHead>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => setView(r.id)} searchKeys={['name', 'id', 'role', 'area', 'phone']} filters={[{ key: 'role', label: 'Role', options: ROLES }, { key: 'status', label: 'Status', options: ['Active', 'On leave', 'Inactive'] }]}
      columns={[{ key: 'name', label: 'Employee', render: (r) => <div className="row gap"><Avatar name={r.name} /><div><b>{r.name}</b><div className="muted sm">{r.id} · {r.phone}</div></div></div> }, { key: 'role', label: 'Role' }, { key: 'area', label: 'Area', hideSm: true }, { key: 'joined', label: 'Joined', render: (r) => <D d={r.joined} />, hideSm: true }, { key: 'open', label: 'Open jobs', num: true }, ...(sal ? [{ key: 'salary', label: 'Salary', num: true, render: (r) => (r.salary ? inr(r.salary) : '—') }] : []), { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
    {!sal && <p className="muted sm">Salary information is restricted for your role.</p>}
    {v && <Drawer open title={v.name} badge={<Badge s={v.status} />} sub={`${v.role} · ${v.area}`} onClose={() => setView(null)} footer={can('team', 'full') && <Btn icon="edit" onClick={() => { setM(v); setView(null); }}>Edit</Btn>}>
      <KV items={[['Employee ID', v.id], ['Phone', v.phone], ['Email', v.email], ['Joined', fmtDate(v.joined)], ['Assigned area', v.area], sal && ['Salary (monthly)', v.salary ? inr(v.salary) : '—']]} />
      <h4 className="mt">Open service jobs</h4>{db.jobs.filter((j) => j.employeeId === v.id && OPEN_JOB.includes(j.status)).slice(0, 10).map((j) => <div key={j.id} className="row gap clickable" style={{ padding: '6px 0' }} onClick={() => open('job', j.id)}><b>{j.id}</b><span className="grow">{custName(db, j.customerId)}</span><D d={j.date} /><Badge s={j.status} /></div>)}
      <h4 className="mt">Activity log</h4><ul className="timeline">{db.audit.filter((a) => a.user === v.name).slice(0, 8).map((a) => <li key={a.id}><span className="muted sm">{a.ts}</span>{a.action} · {a.entity}</li>)}</ul>
    </Drawer>}
    {m && <FormModal title={m.id ? `Edit ${m.name}` : 'Add employee'} initial={m.id ? m : { role: 'Field Technician', status: 'Active', joined: TODAY }} onClose={() => setM(null)}
      fields={[{ k: 'name', label: 'Name', req: true }, { k: 'role', label: 'Role', type: 'select', options: ROLES, req: true }, { k: 'phone', label: 'Phone', req: true }, { k: 'joined', label: 'Joining date', type: 'date', req: true }, { k: 'status', label: 'Employment status', type: 'select', options: ['Active', 'On leave', 'Inactive'] }, { k: 'area', label: 'Area (optional)' }, { k: 'salary', label: 'Monthly salary (₹)', type: 'number', req: true }]}
      onSave={(x) => act((d) => { if (m.id) Object.assign(find(d.employees, m.id), x, { salary: x.salary !== undefined ? +x.salary || 0 : find(d.employees, m.id).salary }); else d.employees.push({ ...x, id: uid('E', d.employees, 3), salary: +x.salary || 0 }); audit(d, m.id ? 'Employee updated' : 'Employee added', x.name, x.role); }, 'Employee saved')} />}
  </>;
}

export function Attendance() {
  const { db, act } = useApp(); const days = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13));
  const get = (eid, d) => db.attendance.find((a) => a.employeeId === eid && a.date === d);
  const mark = (eid, status) => act((d) => { let a = d.attendance.find((x) => x.employeeId === eid && x.date === TODAY); if (!a) { a = { date: TODAY, employeeId: eid }; d.attendance.push(a); } a.status = status; a.in = status === 'Present' || status === 'Half day' ? a.in || new Date().toTimeString().slice(0, 5) : ''; }, 'Attendance updated');
  const short = { Present: 'P', Leave: 'L', 'Half day': 'H', 'Weekly off': '–', Absent: 'A' };
  const today = db.employees.map((e) => get(e.id, TODAY)?.status || 'Not marked');
  return <>
    <PageHead title="Attendance" sub="Last 14 days. Mark today's attendance from the right column." />
    <div className="kpis"><Kpi label="Present today" value={today.filter((s) => s === 'Present').length} tone="teal" /><Kpi label="On leave" value={today.filter((s) => s === 'Leave').length} /><Kpi label="Half day" value={today.filter((s) => s === 'Half day').length} /><Kpi label="Not marked" value={today.filter((s) => s === 'Not marked').length} /></div>
    <Card pad={false}><div className="scroll"><table className="tbl tbl-d att"><thead><tr><th>Employee</th>{days.map((d) => <th key={d} className="num">{weekday(d).slice(0, 2)}<br />{+d.slice(8)}</th>)}<th className="num">Present</th><th>Today</th></tr></thead>
      <tbody>{db.employees.map((e) => <tr key={e.id}><td className="nowrap"><b>{e.name}</b><div className="muted sm">{e.role}</div></td>{days.map((d) => { const a = get(e.id, d); return <td key={d} className={'num att-' + (a?.status || '').replace(/\s/g, '')} title={a ? `${a.status} ${a.in ? a.in + '–' + (a.out || '…') : ''}` : ''}>{a ? short[a.status] : ''}</td>; })}<td className="num">{db.attendance.filter((a) => a.employeeId === e.id && a.status === 'Present').length}</td><td><select className="inp inp-sm" aria-label={`Attendance for ${e.name}`} value={get(e.id, TODAY)?.status || ''} onChange={(ev) => mark(e.id, ev.target.value)}><option value="" disabled>Mark…</option>{['Present', 'Half day', 'Leave', 'Absent', 'Weekly off'].map((s) => <option key={s}>{s}</option>)}</select></td></tr>)}</tbody></table></div>
      <div className="dt-pg muted sm">P present · H half day · L leave · A absent · – weekly off</div></Card>
  </>;
}

export function TaskForm({ preset = {}, onClose }) {
  const { db, act } = useApp();
  return <FormModal title={preset.id ? 'Edit task' : 'New task'} initial={{ status: 'To do', priority: 'Normal', due: addDays(TODAY, 2), assignee: db.session.userId, ...preset }} onClose={onClose}
    fields={[{ k: 'title', label: 'Task', req: true, span: 2 }, { k: 'assignee', label: 'Assign to', type: 'select', options: empOpts(db.employees), req: true }, { k: 'due', label: 'Due date', type: 'date', req: true }, { k: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Normal', 'High'] }, { k: 'status', label: 'Status', type: 'select', options: ['To do', 'In progress', 'Done'] }, { k: 'related', label: 'Related record (ID)' }]}
    onSave={(v) => act((d) => { if (preset.id) Object.assign(find(d.tasks, preset.id), v); else d.tasks.unshift({ ...v, id: uid('TSK-', d.tasks, 3) }); }, 'Task saved')} />;
}
export function Tasks() {
  const { db, act } = useApp(); const [m, setM] = useState(null); const [who, setWho] = useState('');
  const list = db.tasks.filter((t) => !who || t.assignee === who);
  return <>
    <PageHead title="Tasks" sub="Internal to-dos across sales, operations and accounts."><select className="inp inp-sm" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Assignee"><option value="">Everyone</option>{db.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select><Btn v="primary" icon="plus" onClick={() => setM({})}>New task</Btn></PageHead>
    <div className="kanban k3">{['To do', 'In progress', 'Done'].map((s) => { const l = list.filter((t) => t.status === s).sort((a, b) => a.due.localeCompare(b.due)); return <div className="kcol" key={s}><div className="kcol-h"><Badge s={s} /><span className="muted sm">{l.length}</span></div>
      {l.map((t) => <div className="kcard" key={t.id}><button className="linkbtn" onClick={() => setM(t)}><b>{t.title}</b></button><span className="row gap sm"><Avatar name={empName(db, t.assignee)} s={20} />{empName(db, t.assignee)}</span><span className={'sm ' + (t.due < TODAY && s !== 'Done' ? 't-red' : 'muted')}>Due {fmtShort(t.due)} · {t.priority}{t.related ? ' · ' + t.related : ''}</span>
        <div className="row gap-s">{s !== 'To do' && <Btn sm v="ghost" icon="left" aria-label="Move back" onClick={() => act((d) => { find(d.tasks, t.id).status = s === 'Done' ? 'In progress' : 'To do'; })} />}{s !== 'Done' && <Btn sm onClick={() => act((d) => { find(d.tasks, t.id).status = s === 'To do' ? 'In progress' : 'Done'; }, s === 'To do' ? 'Started' : 'Task done')}>{s === 'To do' ? 'Start' : 'Mark done'}</Btn>}</div></div>)}
      {!l.length && <span className="muted sm kempty">Nothing here</span>}</div>; })}</div>
    {m && <TaskForm preset={m} onClose={() => setM(null)} />}
  </>;
}

export function perfRows(db, from = '2000-01-01') {
  return db.employees.filter((e) => e.role === 'Field Technician').map((e) => { const js = db.jobs.filter((j) => j.employeeId === e.id && (j.completedAt || j.date) >= from); const done = js.filter((j) => j.status === 'Completed'); const failed = js.filter((j) => j.status === 'Failed Visit'); const onTime = done.filter((j) => (j.completedAt || j.date).slice(0, 10) <= j.dueDate).length;
    return { id: e.id, name: e.name, area: e.area, done: done.length, failed: failed.length, open: js.filter((j) => OPEN_JOB.includes(j.status)).length, overdue: js.filter((j) => OPEN_JOB.includes(j.status) && j.date < TODAY).length, bottles: sum(done, (j) => j.actual || 0), rate: done.length + failed.length ? Math.round((done.length / (done.length + failed.length)) * 100) : 0, onTime: done.length ? Math.round((onTime / done.length) * 100) : 0, att: db.attendance.filter((a) => a.employeeId === e.id && a.status === 'Present').length }; });
}
export function Performance() {
  const { db } = useApp(); const rows = perfRows(db);
  const salesRows = db.employees.filter((e) => e.role === 'Sales Employee').map((e) => ({ id: e.id, name: e.name, enq: db.enquiries.filter((x) => x.assigned === e.id).length, conv: db.enquiries.filter((x) => x.assigned === e.id && x.stage === 'Converted').length, custs: db.customers.filter((c) => c.salesRep === e.id).length, mrr: sum(db.subscriptions.filter((s) => s.status === 'Active' && find(db.customers, s.customerId).salesRep === e.id), (s) => s.amount) }));
  return <>
    <PageHead title="Employee performance" sub="Field service and sales metrics." />
    <Card title="Technicians"><Legend items={[{ label: 'Completed' }, { label: 'Open', color: 'var(--c6)' }, { label: 'Failed', color: 'var(--c5)' }]} /><BarChart labels={rows.map((r) => r.name.split(' ')[0])} series={[{ name: 'Completed', data: rows.map((r) => r.done) }, { name: 'Open', data: rows.map((r) => r.open), color: 'var(--c6)' }, { name: 'Failed', data: rows.map((r) => r.failed), color: 'var(--c5)' }]} height={220} /></Card>
    <Card pad={false}><DataTable rows={rows} hideSearch columns={[{ key: 'name', label: 'Technician', render: (r) => <><b>{r.name}</b><div className="muted sm">{r.area}</div></> }, { key: 'done', label: 'Completed', num: true }, { key: 'bottles', label: 'Bottles', num: true }, { key: 'rate', label: 'Success rate', num: true, render: (r) => r.rate + '%' }, { key: 'onTime', label: 'On time', num: true, render: (r) => r.onTime + '%' }, { key: 'open', label: 'Open', num: true }, { key: 'overdue', label: 'Overdue', num: true, render: (r) => r.overdue ? <b className="t-red">{r.overdue}</b> : 0 }, { key: 'att', label: 'Days present (14d)', num: true }]} /></Card>
    <Card title="Sales" pad={false}><DataTable rows={salesRows} hideSearch columns={[{ key: 'name', label: 'Salesperson' }, { key: 'enq', label: 'Enquiries', num: true }, { key: 'conv', label: 'Converted', num: true }, { key: 'custs', label: 'Customers owned', num: true }, { key: 'mrr', label: 'Active billing', num: true, render: (r) => inr(r.mrr) }]} /></Card>
  </>;
}

// ======================= Employee portal =======================
export function MyPortal() {
  const { db, act, open, me } = useApp(); const isTech = me.role === 'Field Technician';
  const [eid, setEid] = useState(isTech ? me.id : 'E007'); const [tab, setTab] = useState('Today'); const [exp, setExp] = useState(false);
  const e = find(db.employees, eid); const mine = db.jobs.filter((j) => j.employeeId === eid);
  const todayJobs = mine.filter((j) => (j.date === TODAY || (j.date < TODAY && OPEN_JOB.includes(j.status)))).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = mine.filter((j) => j.date > TODAY && OPEN_JOB.includes(j.status)).sort((a, b) => a.date.localeCompare(b.date));
  const done = mine.filter((j) => ['Completed', 'Failed Visit'].includes(j.status)).sort((a, b) => b.date.localeCompare(a.date));
  const att = db.attendance.find((a) => a.employeeId === eid && a.date === TODAY);
  const checkIn = () => act((d) => { let a = d.attendance.find((x) => x.employeeId === eid && x.date === TODAY); if (!a) { a = { date: TODAY, employeeId: eid }; d.attendance.push(a); } if (!a.in || a.status !== 'Present') { a.status = 'Present'; a.in = new Date().toTimeString().slice(0, 5); a.out = ''; } else a.out = new Date().toTimeString().slice(0, 5); }, att?.in && att.status === 'Present' ? 'Checked out' : 'Checked in');
  const JobCard = (j) => { const loc = locOf(db, j.customerId, j.locationId); return <div className="pjob" key={j.id}>
    <div className="row gap"><b className="grow">{j.customerId ? custName(db, j.customerId) : j.deviceId}</b><Badge s={j.status} /></div>
    <span className="muted sm">{j.type} · {fmtDate(j.date)}{j.date < TODAY && OPEN_JOB.includes(j.status) ? ' · overdue' : ''} · {j.expected} bottles {prodName(db, find(db.subscriptions, j.subId)?.fragranceId)}</span>
    {loc && <span className="sm"><Icon n="pin" s={13} /> {loc.name}, {loc.address}</span>}
    {loc?.instructions && <span className="sm pinst">{loc.instructions}</span>}
    <div className="row gap wrap"><Btn sm v={OPEN_JOB.includes(j.status) ? 'primary' : 'default'} onClick={() => open('job', j.id)}>{j.status === 'In Progress' ? 'Continue' : ['Assigned', 'Accepted', 'Rescheduled'].includes(j.status) ? 'Open & start' : 'View'}</Btn>{loc?.phone && <span className="muted sm">{loc.contact} · {loc.phone}</span>}</div>
  </div>; };
  return <>
    <PageHead title={isTech ? `Hi ${e.name.split(' ')[0]}` : 'Employee portal'} sub={isTech ? 'Your jobs, tasks, expenses and attendance.' : 'Preview what a field employee sees. Switch user from the profile menu to log in as one.'}>
      {!isTech && <Select options={empOpts(db.employees.filter((x) => x.role === 'Field Technician'))} value={eid} onChange={(ev) => setEid(ev.target.value)} />}
      <Btn v={att?.in && att.status === 'Present' && !att.out ? 'default' : 'primary'} icon="clock" onClick={checkIn}>{att?.in && att.status === 'Present' ? (att.out ? `Checked out ${att.out}` : `Check out (in ${att.in})`) : 'Check in'}</Btn>
    </PageHead>
    <div className="kpis kpis-sm"><Kpi label="Today & overdue" value={todayJobs.filter((j) => OPEN_JOB.includes(j.status)).length} /><Kpi label="Upcoming" value={upcoming.length} /><Kpi label="Completed (all)" value={mine.filter((j) => j.status === 'Completed').length} /><Kpi label="My open tasks" value={db.tasks.filter((t) => t.assignee === eid && t.status !== 'Done').length} /></div>
    <Tabs value={tab} onChange={setTab} tabs={["Today", 'Upcoming', 'Completed', 'My Tasks', 'My Expenses', 'My Attendance']} />
    {tab === 'Today' && (todayJobs.length ? <div className="pjobs">{todayJobs.map(JobCard)}</div> : <Empty icon="check" title="No jobs today" />)}
    {tab === 'Upcoming' && (upcoming.length ? <div className="pjobs">{upcoming.map(JobCard)}</div> : <Empty title="No upcoming jobs" />)}
    {tab === 'Completed' && (done.length ? <div className="pjobs">{done.slice(0, 20).map(JobCard)}</div> : <Empty title="Nothing completed yet" />)}
    {tab === 'My Tasks' && <Card pad={false}>{db.tasks.filter((t) => t.assignee === eid).map((t) => <div key={t.id} className="row gap" style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)' }}><span className="grow"><b>{t.title}</b><div className="muted sm">Due {fmtShort(t.due)}</div></span><Badge s={t.status} />{t.status !== 'Done' && <Btn sm onClick={() => act((d) => { find(d.tasks, t.id).status = 'Done'; }, 'Task done')}>Done</Btn>}</div>)}{!db.tasks.some((t) => t.assignee === eid) && <Empty title="No tasks" />}</Card>}
    {tab === 'My Expenses' && <><Btn v="primary" icon="plus" onClick={() => setExp(true)}>Submit expense</Btn><div className="mt" /><Card pad={false}><DataTable rows={db.expenses.filter((x) => x.employeeId === eid)} hideSearch columns={[{ key: 'title', label: 'Expense' }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card></>}
    {tab === 'My Attendance' && <Card pad={false}><DataTable rows={db.attendance.filter((a) => a.employeeId === eid).map((a) => ({ ...a, id: a.date })).reverse()} hideSearch columns={[{ key: 'date', label: 'Date', render: (r) => <>{weekday(r.date)} <D d={r.date} /></> }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }, { key: 'in', label: 'In' }, { key: 'out', label: 'Out' }]} /></Card>}
    {exp && <ExpenseFormFor eid={eid} onClose={() => setExp(false)} />}
  </>;
}
const ExpenseFormFor = ({ eid, onClose }) => <ExpenseForm onClose={onClose} />;

export const PAGES = { employees: Employees, attendance: Attendance, tasks: Tasks, performance: Performance, 'my-portal': MyPortal };
