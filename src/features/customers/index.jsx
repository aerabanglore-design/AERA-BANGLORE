'use client';
import React, { useState } from 'react';
import { useApp, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, PdfModal, Drawer, Field, Input, Num, DateIn, Select, Textarea, Tabs, Seg, KV, Empty, D, Icon, BrandMark, Menu, Toggle, FormModal, Avatar, validate , Next } from '@/components/ui/index';
import { TODAY, inr, fmtDate, fmtShort, addDays, sum, uid, round2 } from '@/lib/domain/util';
import { find, invStatus, invBalance, customerOutstanding, customerAdvance, audit, notify, queueMessage, OPEN_JOB, intervalLabel, STATES, custState, invPaid } from '@/lib/domain/engine';
import { techForAddress, custName, empName, locName, prodName, planName, sales, techs, empOpts, custOpts, CUSTOMER_TYPES, SOURCES, STAGES } from '@/lib/domain/lookups';
import { LedgerTable, BillingWizard } from '@/features/finance/index';

// ======================= Enquiries =======================
const enqFields = (db) => [
  { k: 'name', label: 'Prospect / business name', req: true, span: 2 }, { k: 'type', label: 'Customer type', type: 'select', options: CUSTOMER_TYPES, req: true }, { k: 'contact', label: 'Contact person', req: true },
  { k: 'phone', label: 'Phone', req: true }, { k: 'email', label: 'Email', type: 'email' }, { k: 'location', label: 'Location', req: true }, { k: 'source', label: 'Source', type: 'select', options: SOURCES, req: true },
  { k: 'assigned', label: 'Assigned sales employee', type: 'select', options: empOpts(sales(db)), req: true }, { k: 'value', label: 'Expected monthly value (₹)', type: 'number' }, { k: 'followUp', label: 'Next follow-up', type: 'date' },
];
export function EnquiryForm({ params = {}, onClose }) {
  const { db, act } = useApp(); const e = params.id ? find(db.enquiries, params.id) : null;
  return <FormModal title={e ? `Edit ${e.id}` : 'New enquiry'} fields={enqFields(db)} initial={e || { source: 'Website', type: 'Business', assigned: 'E004', followUp: addDays(TODAY, 1) }} onClose={onClose}
    onSave={(v) => act((d) => { if (e) Object.assign(find(d.enquiries, e.id), v); else { const id = uid('ENQ-', d.enquiries, 3); d.enquiries.unshift({ ...v, id, stage: 'New', created: TODAY, notes: [{ t: TODAY, by: empName(d, d.session.userId), text: `Enquiry captured via ${v.source}` }], calls: [], value: Number(v.value) || 0 }); notify(d, 'New enquiry', `New enquiry: ${v.name}`, `${v.type} · ${v.location}`, { page: 'enquiries' }); audit(d, 'Enquiry created', id, v.name); if (v.followUp) d.followups.unshift({ id: uid('FU-', d.followups, 3), ref: id, refType: 'enquiry', title: `First call – ${v.name}`, date: v.followUp, type: 'Call', assigned: v.assigned, done: false, notes: '' }); } }, e ? 'Enquiry updated' : 'Enquiry added')} />;
}
export function convertEnquiry(d, enqId) {
  const e = find(d.enquiries, enqId); const id = uid('C', d.customers, 3); const lid = uid('L', d.customers.flatMap((c) => c.locations), 3);
  d.customers.push({ id, name: e.name, business: ['Individual', 'Residential'].includes(e.type) ? '' : e.name, type: e.type, contact: e.contact, phone: e.phone, whatsapp: e.phone, email: e.email, address: e.location, gstin: '', pan: '', status: 'Active', source: e.source, salesRep: e.assigned, created: TODAY, notes: `Converted from ${e.id}`, activities: [{ t: TODAY, text: `Converted from enquiry ${e.id}` }],
    billing: { mode: 'Separate', frequency: 'Monthly', billingDay: 1, terms: 15, autoInvoice: true, manualApproval: false, tax: 'GST 18%', delivery: 'WhatsApp', contactName: e.contact, contactEmail: e.email, group: '', period: 'Calendar month', currency: 'INR' },
    locations: [{ id: lid, name: 'Main site', address: e.location, contact: e.contact, phone: e.phone, technician: techForAddress(e.location, d), instructions: '' }] });
  e.stage = 'Converted'; e.customerId = id; e.followUp = null; e.notes.push({ t: TODAY, by: empName(d, d.session.userId), text: `Converted to customer ${id}` });
  for (const q of d.quotations.filter((q) => q.enquiryId === enqId)) { q.customerId = id; q.locationId = lid; }
  audit(d, 'Enquiry converted', enqId, `Customer ${id}`); return id;
}
function EnquiryDrawer({ id, onClose }) {
  const { db, act, open, confirm } = useApp(); const e = find(db.enquiries, id); const [note, setNote] = useState(''); const [call, setCall] = useState(null); const [fu, setFu] = useState(false); const [edit, setEdit] = useState(false);
  if (!e) return null;
  const setStage = (s) => act((d) => { const x = find(d.enquiries, id); x.stage = s; x.notes.push({ t: TODAY, by: empName(d, d.session.userId), text: `Stage → ${s}` }); }, `Stage: ${s}`);
  const conv = async () => { if (!(await confirm({ title: `Convert ${e.name} to a customer?`, body: 'A customer record with one location is created from this enquiry. Linked quotations move to the customer.', ok: 'Convert' }))) return; const cid = act((d) => convertEnquiry(d, id), 'Customer created'); onClose(); open('customer', cid); };
  return <Drawer open onClose={onClose} title={e.name} badge={<Badge s={e.stage} />} sub={`${e.id} · ${e.type} · ${e.location}`} footer={<div className="row wrap gap">
    {e.stage !== 'Converted' && e.stage !== 'Lost' && <Btn v="primary" icon="users" onClick={conv}>Convert to customer</Btn>}
    {e.stage !== 'Lost' && <Btn icon="file" onClick={() => open('quotation-new', { enquiryId: id })}>Generate quotation</Btn>}
    <Btn icon="phone" onClick={() => setCall({ outcome: 'Interested', text: '' })}>Record call</Btn><Btn icon="calendar" onClick={() => setFu(true)}>Schedule follow-up</Btn>
    <Menu items={[{ label: 'Edit', icon: 'edit', onClick: () => setEdit(true) }, e.customerId && { label: 'Open customer', icon: 'user', onClick: () => open('customer', e.customerId) }, { label: 'Mark lost', icon: 'ban', danger: true, onClick: () => act((d) => { const x = find(d.enquiries, id); x.stage = 'Lost'; x.lostReason = 'Marked lost'; }, 'Marked lost') }]} />
  </div>}>
    <Next>{e.stage === 'Converted' ? 'Open the customer to add locations and create a subscription.' : e.stage === 'Lost' ? null : ['Quotation Sent', 'Negotiation'].includes(e.stage) ? 'When the customer agrees, approve the quotation in Quotations, or convert to customer now.' : 'Record a call or schedule a site visit. When the customer is ready, click Convert to customer.'}</Next>
    <Field label="Stage"><Select options={STAGES} value={e.stage} onChange={(ev) => setStage(ev.target.value)} /></Field>
    <div className="mt"><KV items={[['Contact', e.contact], ['Phone', e.phone], ['Email', e.email || '—'], ['Source', e.source], ['Assigned to', <Select key="k146" options={empOpts(sales(db))} value={e.assigned} onChange={(ev) => act((d) => { find(d.enquiries, id).assigned = ev.target.value; }, 'Reassigned')} />], ['Expected value', e.value ? inr(e.value) + '/month' : '—'], ['Next follow-up', fmtDate(e.followUp)], ['Created', fmtDate(e.created)]]} /></div>
    <h4 className="mt">Calls</h4>{e.calls.length ? <ul className="timeline">{e.calls.map((c, i) => <li key={i}><span className="muted sm">{c.t} · {c.by} · {c.outcome}</span>{c.text}</li>)}</ul> : <p className="muted sm">No calls logged.</p>}
    <h4 className="mt">Notes</h4><ul className="timeline">{[...e.notes].reverse().map((n, i) => <li key={i}><span className="muted sm">{n.t} · {n.by}</span>{n.text}</li>)}</ul>
    <div className="row gap mt"><Input placeholder="Add a note…" value={note} onChange={(ev) => setNote(ev.target.value)} /><Btn disabled={!note} onClick={() => { act((d) => find(d.enquiries, id).notes.push({ t: TODAY, by: empName(d, d.session.userId), text: note }), 'Note added'); setNote(''); }}>Add</Btn></div>
    {call && <Modal open title="Record call" onClose={() => setCall(null)} footer={<><Btn onClick={() => setCall(null)}>Cancel</Btn><Btn v="primary" onClick={() => { act((d) => { const x = find(d.enquiries, id); x.calls.push({ t: TODAY, by: empName(d, d.session.userId), ...call }); if (x.stage === 'New') x.stage = 'Contacted'; }, 'Call logged'); setCall(null); }}>Save</Btn></>}><Field label="Outcome"><Seg options={['Interested', 'Call back', 'Not reachable', 'Not interested']} value={call.outcome} onChange={(o) => setCall({ ...call, outcome: o })} /></Field><Field label="Summary"><Textarea value={call.text} onChange={(ev) => setCall({ ...call, text: ev.target.value })} /></Field></Modal>}
    {fu && <FollowupForm onClose={() => setFu(false)} preset={{ ref: id, refType: 'enquiry', title: `Follow up – ${e.name}`, assigned: e.assigned }} />}
    {edit && <EnquiryForm params={{ id }} onClose={() => setEdit(false)} />}
  </Drawer>;
}
export function Enquiries() {
  const { db, open } = useApp(); const [view, setView] = useState('Pipeline');
  const rows = db.enquiries.map((e) => ({ ...e, rep: empName(db, e.assigned) }));
  const openPipe = rows.filter((e) => !['Converted', 'Lost'].includes(e.stage));
  return <>
    <PageHead title="Enquiries" sub="Lead pipeline from first contact to conversion."><Seg options={['Pipeline', 'Table']} value={view} onChange={setView} /><Btn v="primary" icon="plus" onClick={() => open('enquiry-new')}>Add enquiry</Btn></PageHead>
    <div className="kpis"><Kpi label="Open enquiries" value={openPipe.length} /><Kpi label="Pipeline value" value={inr(sum(openPipe, (e) => e.value)) + '/mo'} /><Kpi label="Converted" value={rows.filter((e) => e.stage === 'Converted').length} tone="teal" /><Kpi label="Follow-ups due" value={db.followups.filter((f) => !f.done && f.date <= TODAY).length} tone="amber" /></div>
    {view === 'Pipeline' ? <div className="kanban">{STAGES.map((s) => { const list = rows.filter((e) => e.stage === s); return <div className="kcol" key={s}><div className="kcol-h"><Badge s={s} /><span className="muted sm">{list.length}</span></div>
      {list.map((e) => <button className="kcard" key={e.id} onClick={() => open('enquiry', e.id)}><b>{e.name}</b><span className="muted sm">{e.type} · {e.location}</span><span className="row gap sm"><Avatar name={e.rep} s={20} />{e.rep.split(' ')[0]}<span className="grow" />{e.value ? inr(e.value) : ''}</span>{e.followUp && <span className={'sm ' + (e.followUp < TODAY ? 't-red' : 'muted')}>Follow-up {fmtShort(e.followUp)}</span>}</button>)}
      {!list.length && <span className="muted sm kempty">None</span>}</div>; })}</div>
      : <Card pad={false}><DataTable rows={rows} onRow={(r) => open('enquiry', r.id)} searchKeys={['name', 'contact', 'location', 'id']} filters={[{ key: 'stage', label: 'Stage', options: STAGES }, { key: 'rep', label: 'Owner', options: [...new Set(rows.map((r) => r.rep))] }]}
        columns={[{ key: 'id', label: 'ID' }, { key: 'name', label: 'Prospect', render: (r) => <><b>{r.name}</b><div className="muted sm">{r.contact} · {r.phone}</div></> }, { key: 'type', label: 'Type', hideSm: true }, { key: 'source', label: 'Source', hideSm: true }, { key: 'rep', label: 'Owner' }, { key: 'followUp', label: 'Follow-up', render: (r) => <D d={r.followUp} /> }, { key: 'stage', label: 'Stage', render: (r) => <Badge s={r.stage} /> }]} /></Card>}
  </>;
}

// ======================= Follow-ups =======================
function FollowupForm({ onClose, preset = {} }) {
  const { db, act } = useApp();
  const refs = [...db.enquiries.filter((e) => !['Converted', 'Lost'].includes(e.stage)).map((e) => ({ value: e.id, label: `${e.name} (enquiry)` })), ...db.customers.map((c) => ({ value: c.id, label: `${c.name} (customer)` }))];
  return <FormModal title="Schedule follow-up" onClose={onClose} initial={{ date: addDays(TODAY, 1), type: 'Call', assigned: db.session.userId, ...preset }}
    fields={[{ k: 'title', label: 'Title', req: true, span: 2 }, { k: 'ref', label: 'Related to', type: 'select', options: refs, req: true }, { k: 'type', label: 'Type', type: 'select', options: ['Call', 'Meeting', 'Site visit', 'WhatsApp', 'Email'], req: true }, { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'assigned', label: 'Assigned to', type: 'select', options: empOpts(db.employees), req: true }, { k: 'notes', label: 'Notes', type: 'textarea', span: 2 }]}
    onSave={(v) => act((d) => { d.followups.unshift({ ...v, id: uid('FU-', d.followups, 3), refType: v.ref.startsWith('ENQ') ? 'enquiry' : 'customer', done: false }); const e = find(d.enquiries, v.ref); if (e) e.followUp = v.date; }, 'Follow-up scheduled')} />;
}
export function Followups() {
  const { db, act, open } = useApp(); const [tab, setTab] = useState('Open'); const [form, setForm] = useState(false);
  const rows = db.followups.map((f) => ({ ...f, who: empName(db, f.assigned), rel: f.refType === 'enquiry' ? find(db.enquiries, f.ref)?.name : custName(db, f.ref), when: f.done ? 'Done' : f.date < TODAY ? 'Overdue' : f.date === TODAY ? 'Today' : 'Upcoming' })).filter((f) => (tab === 'Open' ? !f.done : tab === 'Done' ? f.done : true));
  return <>
    <PageHead title="Follow-ups" sub="Calls, meetings and site visits for leads and customers."><Btn v="primary" icon="plus" onClick={() => setForm(true)}>Schedule follow-up</Btn></PageHead>
    <Tabs value={tab} onChange={setTab} tabs={['Open', 'Done', 'All']} />
    <Card pad={false}><DataTable rows={rows} searchKeys={['title', 'rel', 'who']} initialSort={{ key: 'date', dir: 'asc' }} filters={[{ key: 'when', label: 'When', options: ['Overdue', 'Today', 'Upcoming', 'Done'] }, { key: 'type', label: 'Type', options: ['Call', 'Meeting', 'Site visit', 'WhatsApp', 'Email'] }]}
      onRow={(r) => open(r.refType === 'enquiry' ? 'enquiry' : 'customer', r.ref)}
      columns={[{ key: 'title', label: 'Follow-up', render: (r) => <><b>{r.title}</b><div className="muted sm">{r.rel} · {r.notes}</div></> }, { key: 'type', label: 'Type' }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'who', label: 'Assigned' }, { key: 'when', label: 'Status', render: (r) => <Badge s={r.when} tone={r.when === 'Overdue' ? 'red' : r.when === 'Today' ? 'amber' : r.when === 'Done' ? 'green' : 'blue'} /> },
        { key: 'a', label: '', nosort: true, stop: true, render: (r) => !r.done ? <div className="row gap-s"><Btn sm onClick={() => act((d) => { find(d.followups, r.id).done = true; }, 'Marked done')}>Done</Btn><Btn sm v="ghost" onClick={() => act((d) => { const f = find(d.followups, r.id); f.date = addDays(f.date < TODAY ? TODAY : f.date, 1); }, 'Moved to next day')}>+1 day</Btn></div> : null }]} /></Card>
    {form && <FollowupForm onClose={() => setForm(false)} />}
  </>;
}

// ======================= Customers =======================
const custFields = (db) => [
  { k: 'name', label: 'Customer / business name', req: true }, { k: 'type', label: 'Type', type: 'select', options: CUSTOMER_TYPES, req: true },
  { k: 'contact', label: 'Contact person', req: true }, { k: 'phone', label: 'Phone / WhatsApp', req: true },
  { k: 'address', label: 'Address', req: true, span: 2 }, { k: 'gstin', label: 'GSTIN (if business)', placeholder: '29ABCDE1234F1Z5' },
  { k: 'stateCode', label: 'State (place of supply)', type: 'select', options: Object.entries(STATES).map(([v, n]) => ({ value: v, label: `${v} · ${n}` })), hint: `Outside ${STATES[db.settings.company.stateCode || '29'] || 'home state'} → IGST on the bill` },
  { k: 'terms', label: 'Credit allowed (days)', type: 'number' }, { k: 'opening', label: `Opening balance owed (₹)`, type: 'number', hint: `Dues before ${fmtDate(db.books.start)}, from your old books` }, { k: 'notes', label: 'Notes', type: 'textarea', span: 2 },
];
function setOpening(d, cid, amt) {
  const ob = find(d.invoices, 'OB-' + cid);
  if (ob) { const paid = invPaid(d, ob.id); if (amt < paid) amt = paid; Object.assign(ob, { subtotal: amt, total: amt }); ob.lines[0].rate = ob.lines[0].amount = amt; if (!amt) d.invoices = d.invoices.filter((i) => i !== ob); return; }
  if (amt > 0) d.invoices.push({ id: 'OB-' + cid, number: 'OB-' + cid, isOpening: true, customerId: cid, mode: 'Opening', date: d.books.start, due: d.books.start, lines: [{ kind: 'Opening', desc: 'Opening balance brought forward', qty: 1, rate: amt, amount: amt, hsn: '' }], subPeriods: [], subtotal: amt, discount: 0, taxRate: 0, tax: 0, total: amt, currency: 'INR', taxType: 'None', state: 'final', credits: [], reminders: [], sent: [], history: [{ t: d.books.start, msg: 'Opening balance from previous records' }] });
}
const gstOk = (v) => (v.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(v.gstin) ? { gstin: 'GSTIN must be 15 characters, e.g. 29ABCDE1234F1Z5' } : {});
export function CustomerForm({ params = {}, onClose }) {
  const { db, act, open } = useApp(); const c = params.id ? find(db.customers, params.id) : null;
  const homeState = db.settings.company.stateCode || '29';
  return <FormModal size="lg" title={c ? `Edit ${c.name}` : 'New customer'} fields={[...custFields(db), ...(c ? [] : [{ k: 'locName', label: 'First location name', req: true }, { k: 'locAddr', label: 'Location address', req: true }])]} validateFn={gstOk}
    initial={c ? { ...c, terms: c.billing.terms, stateCode: custState(c), opening: find(db.invoices, 'OB-' + c.id)?.total || 0 } : { type: 'Business', terms: 15, locName: 'Main site', stateCode: homeState, opening: 0 }} onClose={onClose}
    onSave={(v) => { const id = act((d) => { if (c) { const x = find(d.customers, c.id); const { locName: _, locAddr: __, terms, opening: ___, ...rest } = v; Object.assign(x, rest, { whatsapp: v.phone, business: v.name }); x.billing.terms = +terms || 0; setOpening(d, c.id, +v.opening || 0); audit(d, 'Customer updated', c.id, v.name); return c.id; }
      const id = uid('C', d.customers, 3); const lid = uid('L', d.customers.flatMap((y) => y.locations), 3);
      d.customers.push({ id, name: v.name, business: v.name, type: v.type, contact: v.contact, phone: v.phone, whatsapp: v.phone, email: '', address: v.address, gstin: v.gstin, stateCode: v.stateCode || (v.gstin ? v.gstin.slice(0, 2) : homeState), pan: '', status: 'Active', source: '', salesRep: '', created: TODAY, notes: v.notes, activities: [{ t: TODAY, text: 'Customer created' }],
        billing: { mode: 'Separate', frequency: 'Monthly', billingDay: 1, terms: +v.terms || 0, autoInvoice: true, manualApproval: false, tax: 'GST 18%', delivery: 'WhatsApp', contactName: v.contact, contactEmail: '', group: '', period: 'Calendar month', currency: 'INR' },
        locations: [{ id: lid, name: v.locName, address: v.locAddr, contact: v.contact, phone: v.phone, technician: techForAddress(v.locAddr, d), instructions: '' }] });
      setOpening(d, id, +v.opening || 0); audit(d, 'Customer created', id, v.name); return id; }, c ? 'Customer updated' : 'Customer created'); if (!c) open('customer', id); }} />;
}
export function Customers() {
  const { db, open } = useApp();
  const rows = db.customers.map((c) => { const subs = db.subscriptions.filter((s) => s.customerId === c.id && s.status === 'Active'); return { ...c, subs: subs.length, locs: c.locations.length, mrr: sum(subs, (s) => s.amount), out: customerOutstanding(db, c.id), rep: empName(db, c.salesRep) }; });
  return <>
    <PageHead title="Customers" sub={`${rows.length} customers · ${rows.filter((r) => r.subs).length} with active sites`}><Btn v="primary" icon="plus" onClick={() => open('customer-new')}>Add customer</Btn></PageHead>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('customer', r.id)} searchKeys={['id', 'name', 'business', 'phone', 'email', 'address', 'gstin']}
      filters={[{ key: 'type', label: 'Type', options: CUSTOMER_TYPES }]}
      columns={[{ key: 'name', label: 'Customer', render: (r) => <div className="row gap"><Avatar name={r.name} /><div><b>{r.name}</b><div className="muted sm">{r.id} · {r.contact} · {r.phone}</div></div></div> }, { key: 'type', label: 'Type', hideSm: true }, { key: 'locs', label: 'Locations', num: true, hideSm: true }, { key: 'subs', label: 'Active sites', num: true }, { key: 'mrr', label: 'Monthly', num: true, render: (r) => inr(r.mrr) }, { key: 'out', label: 'Outstanding', num: true, render: (r) => r.out ? <b className={r.out ? 't-red' : ''}>{inr(r.out)}</b> : '—' }]} /></Card>
  </>;
}

export function CustomerDrawer({ id: rawId, onClose }) {
  const id = typeof rawId === 'object' ? rawId.id : rawId;
  const { db, act, open, go, toast, can } = useApp(); const c = find(db.customers, id); const fin = can('finance', 'view'); const [tab, setTab] = useState(typeof rawId === 'object' ? rawId.tab : 'Overview'); const [m, setM] = useState(null); const [note, setNote] = useState('');
  if (!c) return null;
  const subs = db.subscriptions.filter((s) => s.customerId === id); const invs = db.invoices.filter((i) => i.customerId === id); const pays = db.payments.filter((p) => p.customerId === id);
  const devs = db.devices.filter((d) => d.customerId === id); const jobs = db.jobs.filter((j) => j.customerId === id); const quotes = db.quotations.filter((q) => q.customerId === id);
  const tabs = ['Overview', 'Sites', 'Bills', 'Statement', 'Visits'];
  return <Drawer open wide onClose={onClose} title={c.name} badge={<Badge s={c.status} />} sub={`${c.id} · ${c.type} · ${c.phone}`}
    footer={<div className="row wrap gap"><Btn v="primary" icon="plus" onClick={() => open('sub-new', { customerId: id })}>New site / machines</Btn><Btn icon="wallet" onClick={() => open('payment-new', { customerId: id })}>Record payment</Btn><Btn icon="edit" onClick={() => open('customer-edit', { id })}>Edit</Btn></div>}>
    {fin && <div className="kpis kpis-sm"><Kpi label="Active sites" value={subs.filter((s) => s.status === 'Active').length} sub={`${sum(subs.filter((s) => s.status === 'Active'), (s) => s.devices)} machines`} /><Kpi label="Owes us" value={inr(customerOutstanding(db, id))} tone={customerOutstanding(db, id) ? 'red' : undefined} /><Kpi label="Billed so far" value={inr(sum(invs.filter((i) => i.state === 'final'), (i) => i.total))} /></div>}
    {!subs.some((s) => s.status === 'Active') && <Next>No machines set up yet. Click “New site / machines” to schedule the installation.</Next>}
    <Tabs small value={tab} onChange={setTab} tabs={tabs} />
    {tab === 'Overview' && <div className="grid-2"><KV items={[['Contact', c.contact], ['Phone / WhatsApp', c.phone], ['Address', c.address], ['GSTIN', c.gstin || '—']]} /><KV items={[['Customer since', fmtDate(c.created)], ['Credit allowed', `${c.billing.terms} days`], ['Sites', c.locations.length], ['Notes', c.notes || '—']]} /></div>}
    {tab === 'Sites' && <>{c.locations.map((l) => { const ls = subs.filter((s) => s.locationId === l.id && s.status === 'Active'); return <div className="loc" key={l.id}><div className="row gap"><Icon n="pin" /><b className="grow">{l.name}</b><Btn sm v="ghost" icon="edit" onClick={() => setM({ loc: l })} aria-label="Edit location" /></div><KV items={[['Address', l.address], ['Contact', `${l.contact || '—'} · ${l.phone || ''}`], ['Staff', empName(db, l.technician)], ['Instructions', l.instructions || '—']]} />{subs.filter((x) => x.locationId === l.id).map((x) => <button key={x.id} className="sitechip" onClick={() => open('subscription', x.id)}><b>{x.id}</b> {x.devices} machine(s) × {inr(x.rate || 0)} · renewal day {x.billingDay} <Badge s={x.status} /></button>)}{!subs.some((x) => x.locationId === l.id) && <Btn sm v="primary" icon="plus" onClick={() => open('sub-new', { customerId: id })}>Set up machines here</Btn>}</div>; })}<Btn icon="plus" onClick={() => setM({ loc: {} })}>Add location</Btn></>}
    {tab === 'Subscriptions' && <MiniTable rows={subs} onRow={(s) => open('subscription', s.id)} cols={[['ID', (s) => <b>{s.id}</b>], ['Location', (s) => locName(db, id, s.locationId)], ['Machine', (s) => `${s.devices} · ${s.machine?.mode || 'Free'}`], ['Machines × rate', (s) => `${s.devices} × ${inr(s.rate || 0)}`], ['Renewal day', (s) => s.billingDay], ['Status', (s) => <Badge s={s.status} />]]} />}
    {tab === 'Devices' && <MiniTable rows={devs} onRow={(d) => open('device', d.id)} cols={[['Device', (d) => <b>{d.id}</b>], ['Model', (d) => d.model], ['Location', (d) => locName(db, id, d.locationId)], ['Ownership', (d) => d.ownership], ['Status', (d) => <Badge s={d.status} />]]} />}
    {tab === 'Bills' && <MiniTable rows={invs} onRow={(i) => open('invoice', i.id)} cols={[['Invoice', (i) => <b>{i.number}</b>], ['Date', (i) => fmtDate(i.date)], ['Mode', (i) => i.mode], ['Total', (i) => inr(i.total, 2)], ['Balance', (i) => inr(Math.max(0, invBalance(db, i)), 2)], ['Status', (i) => <Badge s={invStatus(db, i)} />]]} />}
    {tab === 'Statement' && <><MiniTable rows={pays} onRow={(p) => open('payment', p.id)} cols={[['Payment', (p) => <b>{p.id}</b>], ['Date', (p) => fmtDate(p.date)], ['Method', (p) => p.method], ['Amount', (p) => inr(p.amount, 2)], ['Status', (p) => <Badge s={p.status} />]]} /><h4 className="mt">Account statement</h4><LedgerTable cid={id} /></>}
    {tab === 'Visits' && <MiniTable rows={jobs} onRow={(j) => open('job', j.id)} cols={[['Job', (j) => <b>{j.id}</b>], ['Type', (j) => j.type], ['Date', (j) => fmtDate(j.date)], ['Location', (j) => locName(db, id, j.locationId)], ['Bottles', (j) => j.actual ?? j.expected], ['Technician', (j) => empName(db, j.employeeId)], ['Status', (j) => <Badge s={j.status} />]]} />}
    {tab === 'Quotations' && <MiniTable rows={quotes} onRow={(q) => open('quotation', q.id)} cols={[['Quotation', (q) => <b>{q.number}</b>], ['Date', (q) => fmtDate(q.date)], ['Monthly', (q) => inr(q.monthly)], ['Valid till', (q) => fmtDate(q.validTill)], ['Status', (q) => <Badge s={q.status} />]]} />}
    {tab === 'Activities' && <ul className="timeline">{[...subs.flatMap((s) => s.history.map((h) => ({ t: h.t, text: `${s.id}: ${h.action} · ${h.detail}` }))), ...invs.map((i) => ({ t: i.date, text: `Invoice ${i.number} · ${inr(i.total)}` })), ...pays.map((p) => ({ t: p.date, text: `Payment ${p.id} · ${inr(p.amount)} via ${p.method}` })), ...jobs.filter((j) => j.status === 'Completed' || j.status === 'Failed Visit').map((j) => ({ t: j.date, text: `${j.type} ${j.id} · ${j.status}` })), ...(c.activities || [])].sort((a, b) => b.t.localeCompare(a.t)).slice(0, 40).map((a, i) => <li key={i}><span className="muted sm">{a.t}</span>{a.text}</li>)}</ul>}
    {tab === 'Notes' && <><p className="prewrap">{c.notes || <span className="muted">No notes yet.</span>}</p><div className="row gap"><Input placeholder="Append a note…" value={note} onChange={(e) => setNote(e.target.value)} /><Btn disabled={!note} onClick={() => { act((d) => { const x = find(d.customers, id); x.notes = (x.notes ? x.notes + '\n' : '') + `${TODAY}: ${note}`; }, 'Note saved'); setNote(''); }}>Add</Btn></div></>}
    {tab === 'Billing Preferences' && <BillingPrefs c={c} onPreview={() => setM({ wizard: true })} />}
    {m?.loc && <LocationForm c={c} loc={m.loc} onClose={() => setM(null)} />}
    {m?.wizard && <BillingWizard presetCustomer={id} onClose={() => setM(null)} />}
  </Drawer>;
}
export const MiniTable = ({ rows, cols, onRow }) => rows.length ? <div className="scroll"><table className="tbl tbl-d tbl-cards"><thead><tr>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id || i} className={onRow ? 'clickable' : ''} onClick={() => onRow?.(r)}>{cols.map(([h, f], ci) => <td key={h} data-label={h} className={ci === 0 ? 'c-first' : undefined}>{f(r)}</td>)}</tr>)}</tbody></table></div> : <Empty title="Nothing yet" />;

function LocationForm({ c, loc, onClose }) {
  const { db, act } = useApp();
  return <FormModal title={loc.id ? `Edit ${loc.name}` : 'Add location'} initial={loc} onClose={onClose}
    fields={[{ k: 'name', label: 'Location name', req: true }, { k: 'contact', label: 'Contact person' }, { k: 'address', label: 'Address', req: true, span: 2 }, { k: 'phone', label: 'Contact number' }, { k: 'technician', label: 'Assigned technician', type: 'select', options: empOpts(techs(db)) }, { k: 'instructions', label: 'Service instructions', type: 'textarea', span: 2 }]}
    onSave={(v) => act((d) => { const x = find(d.customers, c.id); if (loc.id) Object.assign(x.locations.find((l) => l.id === loc.id), v); else x.locations.push({ ...v, technician: v.technician || techForAddress(v.address, d), id: uid('L', d.customers.flatMap((y) => y.locations), 3) }); }, loc.id ? 'Location updated' : 'Location added')} />;
}
function BillingPrefs({ c, onPreview }) {
  const { act } = useApp(); const [b, setB] = useState({ ...c.billing }); const set = (k, v) => setB({ ...b, [k]: v });
  const dirty = JSON.stringify(b) !== JSON.stringify(c.billing);
  return <div>
    <div className="alert a-blue mb"><Icon n="receipt" /><div><b>A bill is raised at every installation and renewal visit</b>Credit terms decide when an unpaid bill becomes overdue. Refill rates are set per site.</div></div>
    <div className="grid2">
      <Field label="Billing frequency"><Select options={['Monthly', 'Quarterly', 'Half-yearly', 'Annual']} value={b.frequency} onChange={(e) => set('frequency', e.target.value)} /></Field>
      <Field label="Billing day"><Num value={b.billingDay} onChange={(v) => set('billingDay', v)} /></Field>
      <Field label="Credit allowed (days)"><Num value={b.terms} onChange={(v) => set('terms', v)} /></Field>
      <Field label="Tax configuration"><Select options={['GST 18%', 'GST 12%', 'Exempt']} value={b.tax} onChange={(e) => set('tax', e.target.value)} /></Field>
      <Field label="Invoice delivery"><Select options={['WhatsApp', 'Email', 'WhatsApp + Email']} value={b.delivery} onChange={(e) => set('delivery', e.target.value)} /></Field>
      <Field label="Billing currency"><Select options={['INR']} value={b.currency} onChange={(e) => set('currency', e.target.value)} /></Field>
      <Field label="Billing contact"><Input value={b.contactName} onChange={(e) => set('contactName', e.target.value)} /></Field>
      <Field label="Billing email"><Input value={b.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></Field>
      <Field label="Billing group (optional)" hint="Subscriptions with the same group are consolidated together"><Input value={b.group} onChange={(e) => set('group', e.target.value)} /></Field>
      <Field label="Consolidation period"><Select options={['Calendar month', 'Billing cycle']} value={b.period} onChange={(e) => set('period', e.target.value)} /></Field>
      <Field label="Automation"><Toggle checked={b.autoInvoice} onChange={(v) => set('autoInvoice', v)} label="Auto invoice generation" /></Field>
      <Field label="Approval"><Toggle checked={b.manualApproval} onChange={(v) => set('manualApproval', v)} label="Manual invoice approval (drafts)" /></Field>
    </div>
    <div className="row gap mt"><Btn v="primary" disabled={!dirty} onClick={() => act((d) => { const x = find(d.customers, c.id); x.billing = { ...b, billingDay: Number(b.billingDay) || 1, terms: Number(b.terms) || 0 }; audit(d, 'Billing preferences changed', c.id, `Mode ${b.mode}`); }, 'Billing preferences saved')}>Save preferences</Btn></div>
  </div>;
}

// ======================= Quotations =======================
export const quoteTotals = (q) => { const setup = Math.max(0, (q.setup || 0) - (q.setupDiscount || 0)); const monthly = (q.monthly || 0) - (q.discount || 0); const first = monthly + setup + (q.install || 0); const tax = round2((first * (q.taxRate || 0)) / 100); return { setup, monthly, first, tax, firstTotal: round2(first + tax), monthlyWithTax: round2(monthly * (1 + (q.taxRate || 0) / 100)) }; };
export function QuotationForm({ params = {}, onClose }) {
  const { db, act, open } = useApp(); const q = params.id ? find(db.quotations, params.id) : null; const enq = params.enquiryId ? find(db.enquiries, params.enquiryId) : null;
  const plOpts = db.plans.map((p) => ({ value: p.id, label: `${p.name}${p.price ? ' · ' + inr(p.price) : ''}` }));
  const cid0 = params.customerId || enq?.customerId || ''; const init = q || { customerId: cid0, locationId: find(db.customers, cid0)?.locations[0]?.id || '', enquiryId: params.enquiryId || '', prospect: enq?.name || '', planId: 'PL02', fragranceId: 'FR007', devices: 3, bottles: 6, monthly: 4999, setup: 2500, setupDiscount: 0, install: 0, discount: 0, taxRate: 18, validTill: addDays(TODAY, 15), terms: 'Monthly billing in advance. Bottle replacement as per schedule. Devices remain company property unless stated.', billFreq: 'Monthly', replaceN: 1, replaceUnit: 'months' };
  return <FormModal size="lg" title={q ? `Edit ${q.number}` : 'New quotation'} initial={init} onClose={onClose} ok={q ? 'Save new version' : 'Save draft'}
    validateFn={(v) => (!v.customerId && !v.prospect ? { customerId: 'Choose a customer or enter a prospect name' } : v.customerId && !v.locationId ? { locationId: 'Choose the service location' } : {})}
    fields={[{ k: 'customerId', label: 'Customer', type: 'select', options: custOpts(db), placeholder: 'Prospect (not yet a customer)' }, { k: 'prospect', label: 'Prospect name', show: (v) => !v.customerId },
      { k: 'locationId', label: 'Service location', type: 'select', show: (v) => !!v.customerId, options: (v) => (find(db.customers, v.customerId)?.locations || []).map((l) => ({ value: l.id, label: l.name })) },
      { k: 'planId', label: 'Subscription plan', type: 'select', options: plOpts, req: true }, { k: 'fragranceId', label: 'Fragrance', type: 'select', options: db.products.map((p) => ({ value: p.id, label: p.name })), req: true },
      { k: 'devices', label: 'Device quantity', type: 'number', req: true, min: 0 }, { k: 'bottles', label: 'Bottles per replacement', type: 'number', req: true, min: 1 },
      { k: 'monthly', label: 'Monthly recurring charge (₹)', type: 'number', req: true, min: 1 }, { k: 'discount', label: 'Recurring discount (₹)', type: 'number' },
      { k: 'setup', label: 'Setup charge (₹)', type: 'number' }, { k: 'setupDiscount', label: 'Setup discount (₹)', type: 'number', hint: (v) => (v.setup && v.setupDiscount >= v.setup ? 'Setup waived' : '') },
      { k: 'install', label: 'Installation charge (₹)', type: 'number' }, { k: 'taxRate', label: 'GST %', type: 'select', options: [{ value: 18, label: '18%' }, { value: 12, label: '12%' }, { value: 0, label: 'Exempt' }] },
      { k: 'validTill', label: 'Valid until', type: 'date', req: true }, { k: 'terms', label: 'Terms & conditions', type: 'textarea', span: 2 }]}
    extra={(v) => { const t = quoteTotals({ ...v, taxRate: Number(v.taxRate) }); return <div className="qsum"><span>First invoice <b>{inr(t.firstTotal, 2)}</b></span><span>Then monthly <b>{inr(t.monthlyWithTax, 2)}</b> incl. GST</span><span>Setup <b>{t.setup ? inr(t.setup) : 'Waived'}</b></span></div>; }}
    onSave={(v) => { const id = act((d) => { const data = { ...v, taxRate: Number(v.taxRate), devices: Number(v.devices), bottles: Number(v.bottles) };
      if (q) { const x = find(d.quotations, q.id); Object.assign(x, data); x.version += 1; x.status = 'Draft'; x.history.push({ t: TODAY, msg: `Revised (v${x.version})` }); return q.id; }
      const id = uid('QT-', d.quotations, 4); d.quotations.unshift({ ...data, id, number: `QT-2026-${id.slice(3)}`, status: 'Draft', date: TODAY, version: 1, history: [{ t: TODAY, msg: 'Created' }] });
      if (v.enquiryId) { const e = find(d.enquiries, v.enquiryId); if (e && ['New', 'Contacted', 'Site Visit Required', 'Site Visit Completed'].includes(e.stage)) e.stage = 'Quotation Sent'; }
      audit(d, 'Quotation created', id, v.prospect || custName(d, v.customerId)); return id; }, q ? 'Quotation revised' : 'Quotation saved as draft'); open('quotation', id); }} />;
}
export function QuotationDoc({ q }) {
  const { db } = useApp(); const t = quoteTotals(q); const co = db.settings.company; const c = find(db.customers, q.customerId);
  return <div className="invdoc"><div className="inv-top"><div>{!co.logo || co.logo === 'AB' || co.logo === 'SD' ? <BrandMark size={40} style={{ marginBottom: 6 }} /> : <div className="inv-logo">{co.logo}</div>}<b>{co.legal}</b><p>{co.address}</p></div><div className="inv-meta"><h2>Quotation</h2><KV items={[['Number', `${q.number} (v${q.version})`], ['Date', fmtDate(q.date)], ['Valid until', fmtDate(q.validTill)]]} /></div></div>
    <div className="inv-bill"><div><span className="muted sm">Prepared for</span><b>{c ? c.business || c.name : q.prospect}</b><p>{c ? locName(db, c.id, q.locationId) + ' · ' + c.address : ''}</p></div><div><span className="muted sm">Proposal</span><p>{planName(db, q.planId)} · {prodName(db, q.fragranceId)}<br />{q.devices} devices · {q.bottles} bottles per replacement</p></div></div>
    <table className="tbl inv-tbl"><tbody><tr><td>Monthly subscription</td><td className="num">{inr(q.monthly)}</td></tr>{q.discount > 0 && <tr><td>Recurring discount</td><td className="num">−{inr(q.discount)}</td></tr>}<tr><td>Setup fee {q.setupDiscount > 0 && <span className="muted sm">(list {inr(q.setup)}, discount {inr(q.setupDiscount)})</span>}</td><td className="num">{t.setup ? inr(t.setup) : 'Waived'}</td></tr>{q.install > 0 && <tr><td>Installation</td><td className="num">{inr(q.install)}</td></tr>}<tr><td>GST {q.taxRate}% on first invoice</td><td className="num">{inr(t.tax, 2)}</td></tr><tr className="inv-subt"><td>First invoice total</td><td className="num">{inr(t.firstTotal, 2)}</td></tr><tr className="inv-subt"><td>Monthly thereafter (incl. GST)</td><td className="num">{inr(t.monthlyWithTax, 2)}</td></tr></tbody></table>
    <p className="muted sm mt prewrap">{q.terms}</p></div>;
}
function QuotationDrawer({ id, onClose }) {
  const { db, act, open, confirm } = useApp(); const q = find(db.quotations, id); const [pdf, setPdf] = useState(false); const [edit, setEdit] = useState(false);
  if (!q) return null;
  const setS = (s, msg) => act((d) => { const x = find(d.quotations, id); x.status = s; x.history.push({ t: TODAY, msg }); audit(d, `Quotation ${s.toLowerCase()}`, x.number, msg); if (s === 'Rejected' && x.enquiryId) { const e = find(d.enquiries, x.enquiryId); if (e && e.stage !== 'Converted') e.stage = 'Negotiation'; } }, msg);
  const convert = async () => {
    let cid = q.customerId;
    if (!cid && q.enquiryId) { if (!(await confirm({ title: 'Convert prospect first?', body: `${q.prospect} is not a customer yet. The enquiry is converted to a customer, then the subscription form opens.`, ok: 'Convert & continue' }))) return; cid = act((d) => convertEnquiry(d, q.enquiryId)); }
    const c = find(cid === q.customerId ? db.customers : [], cid);
    onClose(); open('sub-new', { customerId: cid, quotationId: id });
  };
  return <Drawer open wide onClose={onClose} title={q.number} badge={<Badge s={q.status} />} sub={`${q.customerId ? custName(db, q.customerId) : q.prospect} · v${q.version}`} footer={<div className="row wrap gap">
    {q.status === 'Draft' && <Btn v="primary" icon="send" onClick={() => { setS('Sent', 'Sent via WhatsApp (simulated)'); act((d) => queueMessage(d, 'WhatsApp', q.customerId ? find(d.customers, q.customerId).whatsapp : find(d.enquiries, q.enquiryId)?.phone || '—', `Quotation ${q.number}`, id)); }}>Send</Btn>}
    {['Draft', 'Sent'].includes(q.status) && <><Btn v={q.status === 'Sent' ? 'primary' : 'default'} icon="check" onClick={() => setS('Approved', 'Approved by customer')}>Approve</Btn><Btn icon="ban" onClick={() => setS('Rejected', 'Rejected by customer')}>Reject</Btn></>}
    {q.status === 'Approved' && <Btn v="primary" icon="repeat" onClick={convert}>Convert to subscription</Btn>}
    {q.status !== 'Converted' && <Btn icon="edit" onClick={() => setEdit(true)}>Revise</Btn>}<Btn icon="download" onClick={() => setPdf(true)}>PDF</Btn></div>}>
    <Next>{{ Draft: 'Send it to the customer (WhatsApp/email, simulated).', Sent: 'When the customer replies, mark it Approved or Rejected.', Approved: 'Convert to subscription: the form opens pre-filled with these prices.', Converted: 'Done. Open the subscription to follow installation and billing.', Rejected: 'Revise the price and send a new version.' }[q.status]}</Next>
    <QuotationDoc q={q} /><h4 className="mt">History</h4><ul className="timeline">{[...q.history].reverse().map((h, i) => <li key={i}><span className="muted sm">{h.t}</span>{h.msg}</li>)}</ul>
    {q.subId && <p className="mt">Converted to <a onClick={() => open('subscription', q.subId)}>{q.subId}</a></p>}
    {pdf && <PdfModal open title={`${q.number}.pdf`} onClose={() => setPdf(false)}><QuotationDoc q={q} /></PdfModal>}
    {edit && <QuotationForm params={{ id }} onClose={() => setEdit(false)} />}
  </Drawer>;
}
export function Quotations() {
  const { db, open } = useApp();
  const rows = db.quotations.map((q) => ({ ...q, who: q.customerId ? custName(db, q.customerId) : q.prospect, first: quoteTotals(q).firstTotal }));
  return <>
    <PageHead title="Quotations" sub="Draft, send, approve and convert into subscriptions. Every revision keeps its history."><Btn v="primary" icon="plus" onClick={() => open('quotation-new')}>New quotation</Btn></PageHead>
    <div className="kpis">{['Draft', 'Sent', 'Approved', 'Converted', 'Rejected'].map((s) => <Kpi key={s} label={s} value={rows.filter((r) => r.status === s).length} />)}</div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('quotation', r.id)} searchKeys={['number', 'who']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'status', label: 'Status', options: ['Draft', 'Sent', 'Approved', 'Rejected', 'Converted'] }]}
      columns={[{ key: 'number', label: 'Quotation', render: (r) => <b>{r.number}</b> }, { key: 'who', label: 'Customer / prospect' }, { key: 'planId', label: 'Plan', render: (r) => planName(db, r.planId), hideSm: true }, { key: 'monthly', label: 'Monthly', num: true, render: (r) => inr(r.monthly) }, { key: 'first', label: 'First invoice', num: true, render: (r) => inr(r.first), hideSm: true }, { key: 'validTill', label: 'Valid till', render: (r) => <D d={r.validTill} /> }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
  </>;
}

export const OVERLAYS = { customer: CustomerDrawer, enquiry: EnquiryDrawer, quotation: QuotationDrawer };
export const MODALS = { 'enquiry-new': EnquiryForm, 'customer-new': CustomerForm, 'customer-edit': CustomerForm, 'quotation-new': QuotationForm };
export const PAGES = { enquiries: Enquiries, customers: Customers, 'follow-ups': Followups, quotations: Quotations };
