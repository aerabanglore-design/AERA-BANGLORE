'use client';
import React, { useState, useMemo } from 'react';
import qrcode from 'qrcode-generator';
import { useApp, FormModal, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, PdfModal, Drawer, Field, Input, Num, DateIn, Select, Textarea, Tabs, Seg, KV, Empty, Money, D, LineChart, BarChart, Donut, HBars, Legend, Icon, BrandMark, Check, Menu, validate , Next } from '@/components/ui/index';
import { TODAY, inr, inrK, fmtDate, fmtShort, addDays, addMonths, monthKey, monthLabel, monthShort, monthStart, monthEnd, sum, round2, diffDays, uid, groupBy } from '@/lib/domain/util';
import { find, gstType, custState, STATES, hsnFor, isOverdue, invStatus, invBalance, invPaid, invCredits, planBilling, executeBilling, recordPayment, customerAdvance, customerOutstanding, payUnallocated, audit, notify, queueMessage, FREQ_MONTHS, taxRateOf } from '@/lib/domain/engine';
import { custName, empName, locName, PAY_METHODS, EXPENSE_CATS, custOpts, empOpts, moneyOpts } from '@/lib/domain/lookups';

// ======================= Invoice document =======================
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const w2 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const w3 = (n) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + w2(n % 100) : '') : w2(n));
export function inWords(amount) {
  let n = Math.floor(amount); const p = Math.round((amount - n) * 100); if (!n && !p) return 'Zero';
  const parts = []; const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(w3(cr) + ' Crore'); if (lk) parts.push(w2(lk) + ' Lakh'); if (th) parts.push(w2(th) + ' Thousand'); if (n) parts.push(w3(n));
  return 'Rupees ' + parts.join(' ') + (p ? ` and ${w2(p)} Paise` : '') + ' Only';
}
function UpiQr({ text }) { const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); }, [text]); return <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />; }
export function InvoiceDoc({ inv }) {
  const { db } = useApp(); const c = find(db.customers, inv.customerId); const co = db.settings.company;
  const paid = invPaid(db, inv.id); const cr = invCredits(inv); const bal = invBalance(db, inv);
  const igst = (inv.taxType || gstType(db, c)) === 'IGST'; const st = custState(c);
  const byRate = {}; for (const l of inv.lines) { const k = l.hsn || hsnFor(db, l.kind) || '—'; byRate[k] = (byRate[k] || 0) + l.amount; }
  const ratio = inv.subtotal ? (inv.subtotal - inv.discount) / inv.subtotal : 1;
  const upi = `upi://pay?pa=${encodeURIComponent(co.upiId || '')}&pn=${encodeURIComponent(co.legal)}&am=${Math.max(0, bal || inv.total).toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.number)}`;
  if (inv.isOpening) return <div className="invdoc"><h3>Opening balance · {c.name}</h3><p>Amount owed before this system started: <b>{inr(inv.total, 2)}</b>. Balance now {inr(Math.max(0, bal), 2)}.</p></div>;
  return <div className="invdoc">
    <div className="inv-top">
      <div>{!co.logo || co.logo === 'AB' || co.logo === 'SD' ? <BrandMark size={40} style={{ marginBottom: 6 }} /> : <div className="inv-logo">{co.logo}</div>}<b>{co.legal}</b><p>{co.address}<br />{co.phone} · {co.email}<br /><b>GSTIN {co.gstin}</b> · State {co.stateCode}-{STATES[co.stateCode] || ''}</p></div>
      <div className="inv-meta"><h2>{inv.state === 'draft' ? 'Draft invoice' : 'Tax invoice'}</h2><KV items={[['Invoice no.', inv.number], ['Date', fmtDate(inv.date)], ['Due date', fmtDate(inv.due)], ['Place of supply', `${st}-${STATES[st] || ''}`], ['Status', <Badge key="k262" s={invStatus(db, inv)} />]]} /></div>
    </div>
    <div className="inv-bill"><div><span className="muted sm">Bill to</span><b>{c.business || c.name}</b><p>{c.address}<br />{c.gstin ? <>GSTIN {c.gstin}</> : 'Unregistered (B2C)'} · State {st}-{STATES[st] || ''}</p></div>
      <div><span className="muted sm">Site / period</span><p>{inv.subPeriods.map((sp) => { const s = find(db.subscriptions, sp.subId); return <span key={sp.subId} className="db">{locName(db, inv.customerId, s?.locationId)} · {fmtShort(sp.periodFrom)} – {fmtDate(sp.periodTo)}</span>; })}</p></div></div>
    <div className="scroll"><table className="tbl inv-tbl"><thead><tr><th>#</th><th>Description</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Taxable value</th></tr></thead>
      <tbody>{inv.lines.map((l, i) => <tr key={i}><td>{i + 1}</td><td>{l.desc}</td><td>{l.hsn || hsnFor(db, l.kind)}</td><td className="num">{l.qty}</td><td className="num">{inr(l.rate, 2)}</td><td className="num">{inr(l.amount, 2)}</td></tr>)}</tbody></table></div>
    <div className="scroll"><table className="tbl tbl-d gst-tbl"><thead><tr><th>HSN/SAC</th><th className="num">Taxable</th>{igst ? <><th className="num">IGST %</th><th className="num">IGST</th></> : <><th className="num">CGST %</th><th className="num">CGST</th><th className="num">SGST %</th><th className="num">SGST</th></>}<th className="num">Total tax</th></tr></thead>
      <tbody>{Object.entries(byRate).map(([h, v]) => { const tv = round2(v * ratio); const tx = round2((tv * inv.taxRate) / 100); return <tr key={h}><td>{h}</td><td className="num">{inr(tv, 2)}</td>{igst ? <><td className="num">{inv.taxRate}%</td><td className="num">{inr(tx, 2)}</td></> : <><td className="num">{inv.taxRate / 2}%</td><td className="num">{inr(tx / 2, 2)}</td><td className="num">{inv.taxRate / 2}%</td><td className="num">{inr(tx / 2, 2)}</td></>}<td className="num">{inr(tx, 2)}</td></tr>; })}</tbody></table></div>
    <div className="inv-tot">
      <div className="inv-pay">{co.upiId && <UpiQr text={upi} />}<div><b>Pay by UPI</b><span>{co.upiId}</span><span className="muted sm">{co.bankLine}</span><span className="muted sm">Amount in words: {inWords(inv.total)}</span><span className="muted sm">{co.footer}</span></div></div>
      <dl>
        <dt>Taxable value</dt><dd>{inr(inv.subtotal - inv.discount, 2)}</dd>
        {igst ? <><dt>IGST {inv.taxRate}%</dt><dd>{inr(inv.tax, 2)}</dd></> : <><dt>CGST {inv.taxRate / 2}%</dt><dd>{inr(inv.tax / 2, 2)}</dd><dt>SGST {inv.taxRate / 2}%</dt><dd>{inr(inv.tax / 2, 2)}</dd></>}
        <dt className="big">Total</dt><dd className="big">{inr(inv.total, 2)}</dd>
        {cr > 0 && <><dt>Discount / write-off</dt><dd>−{inr(cr, 2)}</dd></>}
        {paid > 0 && <><dt>Paid</dt><dd>−{inr(paid, 2)}</dd></>}
        {inv.state === 'final' && <><dt className="big">Balance due</dt><dd className="big">{inr(Math.max(0, bal), 2)}</dd></>}
      </dl>
    </div>
  </div>;
}

// ======================= Invoice drawer =======================
export function InvoiceDrawer({ id, onClose }) {
  const { db, act, toast, confirm, open, can } = useApp();
  const inv = find(db.invoices, id); const [tab, setTab] = useState('Invoice');
  const [modal, setModal] = useState(null);
  if (!inv) return null;
  const st = invStatus(db, inv); const c = find(db.customers, inv.customerId); const bal = invBalance(db, inv); const adv = customerAdvance(db, inv.customerId);
  const fin = can('finance', 'full');
  const approve = () => act((d) => { const i = find(d.invoices, id); i.state = 'final'; i.history.push({ t: TODAY, msg: 'Approved and finalised. Further changes only via credit note.' }); audit(d, 'Invoice finalised', i.number, ''); }, `${inv.number} finalised`);
  const cancelDraft = async () => {
    if (!(await confirm({ title: 'Cancel draft invoice?', body: 'The subscription periods on this draft are released so the next billing run can invoice them again.', ok: 'Cancel draft', danger: true }))) return;
    act((d) => { const i = find(d.invoices, id); i.state = 'cancelled'; i.history.push({ t: TODAY, msg: 'Draft cancelled; subscription periods released' });
      for (const sp of i.subPeriods) { delete d.billed[`${sp.subId}|${sp.periodKey}`]; const s = find(d.subscriptions, sp.subId); if (s && s.nextBill === addMonths(sp.periodFrom, FREQ_MONTHS[s.billFreq] || 1)) s.nextBill = sp.periodFrom; }
      audit(d, 'Draft invoice cancelled', i.number, ''); }, 'Draft cancelled');
  };
  const applyAdvance = () => act((d) => {
    let need = invBalance(d, find(d.invoices, id));
    for (const p of d.payments.filter((p) => p.customerId === inv.customerId && p.status === 'Verified' && payUnallocated(p) > 0)) { if (need <= 0) break; const take = Math.min(need, payUnallocated(p)); p.allocations.push({ invoiceId: id, amount: round2(take) }); need = round2(need - take); find(d.invoices, id).history.push({ t: TODAY, msg: `Advance from ${p.id} applied: ${inr(take, 2)}` }); }
  }, 'Advance applied');
  const actions = <>
    {inv.state === 'draft' && fin && <><Btn v="primary" icon="check" onClick={approve}>Approve & finalise</Btn><Btn icon="edit" onClick={() => setModal('edit')}>Edit draft</Btn><Btn v="ghost" icon="ban" onClick={cancelDraft}>Cancel draft</Btn></>}
    {inv.state === 'final' && bal > 0 && fin && <Btn v="primary" icon="wallet" onClick={() => open('payment-new', { customerId: inv.customerId, invoiceId: id })}>Record payment</Btn>}
    {inv.state === 'final' && bal > 0 && adv > 0 && fin && <Btn icon="zap" onClick={applyAdvance}>Apply advance ({inr(adv)})</Btn>}
    {inv.state === 'final' && <Btn icon="send" onClick={() => setModal('send')}>Send</Btn>}
    <Btn icon="download" onClick={() => setModal('pdf')}>PDF</Btn>
    <Menu items={[{ label: 'Print preview', icon: 'printer', onClick: () => setModal('pdf') }, inv.state === 'final' && fin && { label: 'Issue credit note / adjustment', icon: 'receipt', onClick: () => setModal('credit') }, inv.state === 'final' && bal > 0 && fin && { label: 'Settle balance as discount', icon: 'check', onClick: () => setModal('discount') }, inv.state === 'final' && bal > 0 && fin && { label: 'Write off as bad debt', icon: 'ban', onClick: () => setModal('writeoff') }, { label: 'Open customer', icon: 'user', onClick: () => { onClose(); open('customer', inv.customerId); } }]} />
  </>;
  return <Drawer open onClose={onClose} wide title={inv.number} badge={<Badge s={st} />} sub={`${c.name} · ${inv.jobId ? `raised at visit ${inv.jobId}` : `${inv.mode} · ${inv.subPeriods.length} subscription${inv.subPeriods.length > 1 ? 's' : ''}`}`} footer={<div className="row wrap gap">{actions}</div>}>
    <div className="row wrap gap mb">
      <Kpi label="Total" value={inr(inv.total, 2)} /><Kpi label="Paid" value={inr(invPaid(db, inv.id), 2)} /><Kpi label="Balance" value={inr(Math.max(0, bal), 2)} tone={isOverdue(db, inv) ? 'red' : undefined} /><Kpi label="Due" value={fmtShort(inv.due)} sub={isOverdue(db, inv) ? `${diffDays(TODAY, inv.due)} days overdue` : inv.state === 'final' && bal > 0 ? `in ${diffDays(inv.due, TODAY)} days` : ''} />
    </div>
    <Next>{st === 'Draft' ? 'Approve & finalise to lock the invoice and send it.' : st === 'Paid' ? 'Fully paid. Any change now needs a credit note.' : st === 'Cancelled' ? null : 'Record payment when money arrives. Part payments are fine; online payments count once verified.'}</Next>
    {db.payments.some((p) => p.status === 'Pending Verification' && p.allocations.some((a) => a.invoiceId === id)) && <div className="alert a-amber mb"><Icon n="clock" /><div><b>Online payment awaiting verification</b>{db.payments.filter((p) => p.status === 'Pending Verification' && p.allocations.some((a) => a.invoiceId === id)).map((p) => <span key={p.id}>{inr(p.amount, 2)} via {p.method} · <a onClick={() => open('payment', p.id)}>verify {p.id}</a> </span>)}<div className="sm">The balance updates once the payment is verified against the gateway.</div></div></div>}
    <Tabs small value={tab} onChange={setTab} tabs={['Invoice', { key: 'Payments', label: 'Payments & credits' }, 'History']} />
    <div className="mt">
      {tab === 'Invoice' && <InvoiceDoc inv={inv} />}
      {tab === 'Payments & credits' && <PaymentsOnInvoice inv={inv} />}
      {tab === 'Reminders' && <Reminders inv={inv} />}
      {tab === 'History' && <ul className="timeline">{[...inv.history].reverse().map((h, i) => <li key={i}><span className="muted sm">{h.t}</span>{h.msg}</li>)}</ul>}
    </div>
    {modal === 'edit' && <EditDraft inv={inv} onClose={() => setModal(null)} />}
    {modal === 'send' && <SendInvoice inv={inv} onClose={() => setModal(null)} />}
    {modal === 'pdf' && <PdfModal open title={`${inv.number}.pdf`} onClose={() => setModal(null)}><InvoiceDoc inv={inv} /></PdfModal>}
    {modal === 'credit' && <CreditNote inv={inv} onClose={() => setModal(null)} />}
    {(modal === 'discount' || modal === 'writeoff') && <Modal open size="sm" title={modal === 'discount' ? 'Settle balance as discount' : 'Write off as bad debt'} onClose={() => setModal(null)} footer={<><Btn onClick={() => setModal(null)}>Cancel</Btn><Btn v="primary" onClick={() => { act((d) => { const i = find(d.invoices, id); const amt = invBalance(d, i); const cid = (modal === 'discount' ? 'CN-' : 'WO-') + String(1 + sum(d.invoices, (x) => (x.credits || []).length)).padStart(4, '0'); i.credits.push({ id: cid, kind: modal, date: TODAY, amount: amt, reason: modal === 'discount' ? 'Settlement discount' : 'Written off – not recoverable' }); i.history.push({ t: TODAY, msg: `${modal === 'discount' ? 'Settled as discount' : 'Written off'}: ${inr(amt, 2)}` }); audit(d, modal === 'discount' ? 'Settlement discount' : 'Bad debt written off', i.number, inr(amt, 2)); }, modal === 'discount' ? 'Balance settled as discount' : 'Balance written off'); setModal(null); }}>Confirm {inr(bal, 2)}</Btn></>}><p style={{ margin: 0 }}>{modal === 'discount' ? `The remaining ${inr(bal, 2)} is closed with a discount credit note. Output GST is reduced proportionately.` : `The remaining ${inr(bal, 2)} is written off as a bad debt expense. GST already charged is not reversed.`}</p></Modal>}
  </Drawer>;
}

function PaymentsOnInvoice({ inv }) {
  const { db, open } = useApp();
  const rows = db.payments.flatMap((p) => p.allocations.filter((a) => a.invoiceId === inv.id).map((a) => ({ ...p, alloc: a.amount })));
  return <>
    {rows.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Payment</th><th>Date</th><th>Method</th><th>Status</th><th className="num">Allocated</th></tr></thead><tbody>{rows.map((p) => <tr key={p.id} className="clickable" onClick={() => open('payment', p.id)}><td>{p.id}</td><td><D d={p.date} /></td><td>{p.method}</td><td><Badge s={p.status} /></td><td className="num">{inr(p.alloc, 2)}</td></tr>)}</tbody></table></div> : <Empty icon="wallet" title="No payments yet" sub="Payments allocated to this invoice appear here." />}
    {(inv.credits || []).length > 0 && <><h4 className="mt">Credit notes & adjustments</h4><div className="scroll"><table className="tbl"><thead><tr><th>No.</th><th>Date</th><th>Reason</th><th className="num">Amount</th></tr></thead><tbody>{inv.credits.map((c) => <tr key={c.id}><td>{c.id}</td><td><D d={c.date} /></td><td>{c.reason}</td><td className="num">{inr(c.amount, 2)}</td></tr>)}</tbody></table></div></>}
  </>;
}

function Reminders({ inv }) {
  const { db, act } = useApp(); const sched = db.settings.billing.reminders;
  const st = invStatus(db, inv);
  const send = (k) => act((d) => { const i = find(d.invoices, inv.id); const c = find(d.customers, i.customerId); i.reminders.push({ key: k, date: TODAY, channel: c.billing.delivery, status: 'Queued (simulated)' }); queueMessage(d, 'WhatsApp', c.whatsapp, `Reminder: ${i.number} balance ${inr(invBalance(d, i))}`, i.id); }, 'Reminder queued (simulated, nothing was sent)');
  return <>
    <p className="muted sm mb">Schedule from Settings → Billing. Delivery is simulated until the WhatsApp Cloud API and email provider are connected.</p>
    <div className="scroll"><table className="tbl"><thead><tr><th>Reminder</th><th>Scheduled</th><th>Channel</th><th>Status</th><th /></tr></thead><tbody>
      {sched.filter((s) => s.on).map((s) => { const due = addDays(inv.due, Number(s.key)); const sent = inv.reminders.find((r) => r.key === s.key); const relevant = st !== 'Paid' && st !== 'Cancelled' && st !== 'Draft';
        return <tr key={s.key}><td>{s.label}</td><td><D d={due} /></td><td>{sent?.channel || find(db.customers, inv.customerId).billing.delivery}</td><td>{sent ? <Badge s={sent.status} /> : !relevant ? <Badge s="Not needed" tone="grey" /> : due < TODAY ? <Badge s="Missed" tone="amber" /> : <Badge s="Scheduled" />}</td><td className="num">{relevant && !sent && <Btn sm onClick={() => send(s.key)}>Send now</Btn>}</td></tr>; })}
    </tbody></table></div>
  </>;
}

function EditDraft({ inv, onClose }) {
  const { act } = useApp();
  const [lines, setLines] = useState(inv.lines.map((l) => ({ ...l }))); const [discount, setDiscount] = useState(inv.discount); const [due, setDue] = useState(inv.due);
  const sub = round2(sum(lines, (l) => l.qty * l.rate)); const tax = round2(((sub - (discount || 0)) * inv.taxRate) / 100);
  const save = () => act((d) => { const i = find(d.invoices, inv.id); i.lines = lines.map((l) => ({ ...l, amount: round2(l.qty * l.rate) })); i.discount = Number(discount) || 0; i.subtotal = sub; i.tax = tax; i.total = round2(sub - i.discount + tax); i.due = due; i.history.push({ t: TODAY, msg: `Draft edited · total ${inr(i.total, 2)}` }); }, 'Draft updated') || onClose();
  return <Modal open size="lg" title={`Edit draft ${inv.number}`} sub="Only draft invoices can be edited. Finalised invoices change via credit notes." onClose={onClose} footer={<><span className="grow muted">New total <b>{inr(round2(sub - (discount || 0) + tax), 2)}</b></span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={() => { save(); onClose(); }}>Save draft</Btn></>}>
    <div className="scroll"><table className="tbl"><thead><tr><th>Description</th><th className="num" style={{ width: 80 }}>Qty</th><th className="num" style={{ width: 120 }}>Rate</th><th className="num">Amount</th></tr></thead>
      <tbody>{lines.map((l, i) => <tr key={i}><td><input className="inp" value={l.desc} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, desc: e.target.value } : x)))} /></td><td><Num value={l.qty} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: v || 0 } : x)))} /></td><td><Num value={l.rate} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, rate: v || 0 } : x)))} /></td><td className="num">{inr(l.qty * l.rate)}</td></tr>)}</tbody></table></div>
    <div className="grid2 mt"><Field label="Discount before finalisation (₹)"><Num value={discount} onChange={setDiscount} /></Field><Field label="Due date"><DateIn value={due} onChange={(e) => setDue(e.target.value)} /></Field></div>
  </Modal>;
}

function SendInvoice({ inv, onClose }) {
  const { db, act } = useApp(); const c = find(db.customers, inv.customerId); const [ch, setCh] = useState(c.billing.delivery);
  return <Modal open title={`Send ${inv.number}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" icon="send" onClick={() => { act((d) => { const i = find(d.invoices, inv.id); i.sent.push({ t: TODAY, channel: ch }); i.history.push({ t: TODAY, msg: `Queued for ${ch} delivery (simulated; nothing was sent)` }); if (ch.includes('WhatsApp')) queueMessage(d, 'WhatsApp', c.whatsapp, `Invoice ${i.number}`, i.id); if (ch.includes('Email')) queueMessage(d, 'Email', c.billing.contactEmail || c.email, `Invoice ${i.number}`, i.id); }, 'Queued in outbox (simulated — no message left this prototype)'); onClose(); }}>Queue message</Btn></>}>
    <Field label="Channel"><Seg options={['WhatsApp', 'Email', 'WhatsApp + Email']} value={ch} onChange={setCh} /></Field>
    <div className="msgprev mt"><b>{ch.includes('WhatsApp') ? `WhatsApp to ${c.whatsapp}` : `Email to ${c.billing.contactEmail || c.email}`}</b><p>Hello {c.billing.contactName || c.contact}, your invoice {inv.number} for {inr(inv.total, 2)} is ready. Due {fmtDate(inv.due)}. Pay via the secure link. — {db.settings.company.name}</p></div>
    <p className="muted sm mt">Prototype: messages go to the simulated outbox. Production uses WhatsApp Cloud API templates and an email provider.</p>
  </Modal>;
}

function CreditNote({ inv, onClose }) {
  const { db, act } = useApp(); const [f, setF] = useState({ amount: '', reason: '' }); const [err, setErr] = useState({});
  const max = round2(inv.total - invCredits(inv) - invPaid(db, inv.id));
  const save = () => { const e = validate(f, { amount: { req: true, min: 1 }, reason: { req: true } }); if (f.amount > max) e.amount = `Cannot exceed open balance ${inr(max, 2)}`; setErr(e); if (Object.keys(e).length) return;
    act((d) => { const i = find(d.invoices, inv.id); const id = 'CN-' + String(1 + sum(d.invoices, (x) => (x.credits || []).length)).padStart(4, '0'); i.credits.push({ id, date: TODAY, amount: Number(f.amount), reason: f.reason }); i.history.push({ t: TODAY, msg: `Credit note ${id}: ${inr(f.amount, 2)} · ${f.reason}` }); audit(d, 'Credit note issued', id, `${i.number} · ${f.reason}`); }, 'Credit note issued'); onClose(); };
  return <Modal open title="Issue credit note / adjustment" sub={`${inv.number} is finalised, so it is not edited. The credit reduces the balance and appears in the ledger.`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={save}>Issue credit note</Btn></>}>
    <div className="grid2"><Field label="Amount (₹)" req error={err.amount} hint={`Open balance ${inr(max, 2)}`}><Num value={f.amount} onChange={(v) => { setF({ ...f, amount: v }); if (f.mode === 'Manual' && preset.invoiceId && Object.keys(alloc).length <= 1) setAlloc({ [preset.invoiceId]: Math.min(Number(v) || 0, round2(invBalance(db, find(db.invoices, preset.invoiceId)))) }); }} /></Field><Field label="Reason" req error={err.reason}><Select placeholder="Select…" options={['Service not delivered', 'Billing error', 'Goodwill discount', 'Bottle returned unused', 'Other']} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field></div>
  </Modal>;
}

// ======================= Billing dashboard =======================
export function BillingDashboard() {
  const { db, go, open } = useApp();
  const mk = monthKey(TODAY);
  const fin = db.invoices.filter((i) => i.state === 'final');
  const mrr = sum(db.subscriptions.filter((s) => s.status === 'Active'), (s) => (s.amount + s.rental + s.maintenance + s.extraBottles * s.extraBottleRate - s.discount) / (FREQ_MONTHS[s.billFreq] || 1));
  const thisMonth = fin.filter((i) => monthKey(i.date) === mk); const out = sum(fin, (i) => Math.max(0, invBalance(db, i)));
  const overdue = fin.filter((i) => isOverdue(db, i)); const drafts = db.invoices.filter((i) => i.state === 'draft');
  const plan = useMemo(() => planBilling(db, { asOf: monthEnd(TODAY) }), [db]);
  const months = [...db.legacy.map((l) => l.m), ...new Set(db.invoices.map((i) => monthKey(i.date)))].filter((v, i, a) => a.indexOf(v) === i).sort();
  const billed = months.map((m) => db.legacy.find((l) => l.m === m)?.billed ?? sum(fin.filter((i) => monthKey(i.date) === m), (i) => i.total));
  const coll = months.map((m) => db.legacy.find((l) => l.m === m)?.collected ?? sum(db.payments.filter((p) => p.status === 'Verified' && monthKey(p.date) === m), (p) => p.amount));
  const byMode = [{ label: 'Separate', value: fin.filter((i) => i.mode === 'Separate').length }, { label: 'Consolidated', value: fin.filter((i) => i.mode === 'Consolidated').length }];
  return <>
    <PageHead title="Billing dashboard" sub="Recurring revenue, invoicing and collections at a glance."><Btn icon="zap" v="primary" onClick={() => go('billing-runs', { wizard: true })}>Preview {monthLabel(mk)} billing</Btn></PageHead>
    <div className="kpis">
      <Kpi label="MRR" value={inr(mrr)} sub={`${db.subscriptions.filter((s) => s.status === 'Active').length} active subscriptions`} icon="repeat" />
      <Kpi label={`Invoiced in ${monthShort(mk)}`} value={inr(sum(thisMonth, (i) => i.total))} sub={`${thisMonth.length} invoices`} icon="receipt" onClick={() => go('invoices')} />
      <Kpi label="Due this month, not yet invoiced" value={inr(plan.totals.total)} sub={`${plan.totals.subscriptions} subscriptions · ${plan.failed.length} need attention`} icon="calendar" onClick={() => go('billing-runs', { wizard: true })} />
      <Kpi label="Outstanding" value={inr(out)} sub={`${overdue.length} overdue invoices`} tone={overdue.length ? 'red' : undefined} icon="alert" onClick={() => go('outstanding')} />
      <Kpi label="Drafts awaiting approval" value={drafts.length} sub="Manual-approval customers" icon="file" onClick={() => go('invoices', { status: 'Draft' })} />
    </div>
    <div className="grid-2-1">
      <Card title="Billed vs collected" sub="Jun–Sep imported from the previous system (sample)"><Legend items={[{ label: 'Billed' }, { label: 'Collected' }]} /><BarChart labels={months.map(monthShort)} series={[{ name: 'Billed', data: billed }, { name: 'Collected', data: coll }]} money /></Card>
      <Card title="Invoices by billing mode"><Donut data={byMode} center={[fin.length, 'invoices']} /></Card>
    </div>
    <div className="grid-2">
      <Card title="Overdue invoices" actions={<Btn sm v="ghost" onClick={() => go('outstanding')}>View all</Btn>} pad={false}>
        <MiniInvoices rows={overdue.slice(0, 6)} />
      </Card>
      <Card title="Reminder queue (simulated)" pad={false}>
        {db.outbox.length ? <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Channel</th><th>To</th><th>Subject</th><th>Status</th></tr></thead><tbody>{db.outbox.slice(0, 8).map((m) => <tr key={m.id}><td>{m.channel}</td><td className="nowrap">{m.to}</td><td>{m.subject}</td><td><Badge s={m.status} /></td></tr>)}</tbody></table></div> : <Empty icon="send" title="Outbox empty" sub="Invoices, reminders and receipts you send are queued here. Nothing leaves the prototype." />}
      </Card>
    </div>
  </>;
}
export function MiniInvoices({ rows }) {
  const { db, open } = useApp();
  if (!rows.length) return <Empty icon="check" title="All clear" sub="No invoices in this list." />;
  return <div className="scroll"><table className="tbl tbl-d"><tbody>{rows.map((i) => <tr key={i.id} className="clickable" onClick={() => open('invoice', i.id)}><td><b>{i.number}</b><div className="muted sm">{custName(db, i.customerId)}</div></td><td className="hide-sm"><D d={i.due} /></td><td><Badge s={invStatus(db, i)} /></td><td className="num">{inr(Math.max(0, invBalance(db, i)) || i.total)}</td></tr>)}</tbody></table></div>;
}

// ======================= Recurring billing schedule =======================
export function RecurringBilling() {
  const { db, open, act } = useApp();
  const rows = db.subscriptions.filter((s) => ['Active', 'Paused', 'Suspended'].includes(s.status)).map((s) => { const c = find(db.customers, s.customerId); return { ...s, cname: c.name, mode: c.billing.mode, loc: locName(db, s.customerId, s.locationId), cycle: s.amount + s.rental + s.maintenance + s.extraBottles * s.extraBottleRate - s.discount }; });
  const next30 = rows.filter((r) => r.status === 'Active' && r.nextBill && r.nextBill <= addDays(TODAY, 30));
  return <>
    <PageHead title="Recurring billing" sub="Every subscription's billing schedule. Bottle replacement runs on its own, separate schedule." />
    <div className="kpis">
      <Kpi label="Billing in next 30 days" value={next30.length} sub={inr(sum(next30, (r) => r.cycle)) + ' before tax'} />
      <Kpi label="Separate-mode customers" value={db.customers.filter((c) => c.billing.mode === 'Separate').length} />
      <Kpi label="Consolidated-mode customers" value={db.customers.filter((c) => c.billing.mode === 'Consolidated').length} />
      <Kpi label="Manual approval" value={db.customers.filter((c) => c.billing.manualApproval).length} sub="customers" />
    </div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('subscription', r.id)} searchKeys={['id', 'cname', 'loc']} initialSort={{ key: 'nextBill', dir: 'asc' }}
      filters={[{ key: 'billFreq', label: 'Frequency', options: ['Monthly', 'Quarterly', 'Half-yearly', 'Annual'] }, { key: 'mode', label: 'Mode', options: ['Separate', 'Consolidated'] }, { key: 'status', label: 'Status', options: ['Active', 'Paused', 'Suspended'] }]}
      columns={[{ key: 'id', label: 'Subscription' }, { key: 'cname', label: 'Customer', render: (r) => <><b>{r.cname}</b><div className="muted sm">{r.loc}</div></> }, { key: 'billFreq', label: 'Billing', render: (r) => <>{r.billFreq}<div className="muted sm">day {r.billingDay}</div></> }, { key: 'mode', label: 'Mode', render: (r) => <Badge s={r.mode} />, hideSm: true }, { key: 'nextBill', label: 'Next bill', render: (r) => r.nextBill ? <D d={r.nextBill} /> : '—' }, { key: 'cycle', label: 'Per cycle', num: true, render: (r) => r.cycle > 0 ? inr(r.cycle) : <Badge s="Not set" tone="red" /> }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
  </>;
}

// ======================= Billing runs =======================
export function BillingRuns({ params }) {
  const { db, act, open, toast } = useApp();
  const [wiz, setWiz] = useState(!!params?.wizard); const [logs, setLogs] = useState(null); const [report, setReport] = useState(null);
  const retry = (r) => {
    const plan = planBilling(db, { asOf: r.asOf, onlySubIds: r.failedSubs });
    if (plan.failed.length === r.failedSubs.length && !plan.groups.length) { toast(`Still failing: ${plan.failed.map((f) => `${f.subId} (${f.reason})`).join('; ')}. Fix the subscription and retry.`, 'red'); return; }
    act((d) => executeBilling(d, planBilling(d, { asOf: r.asOf, onlySubIds: r.failedSubs }), { runDate: TODAY, month: r.month, retryOf: r.id }), 'Retry finished; no duplicates created');
  };
  return <>
    <PageHead title="Billing runs" sub="Simulated daily scheduler. Each run is idempotent: a subscription is never invoiced twice for the same period."><Btn v="primary" icon="zap" onClick={() => setWiz(true)}>New billing run</Btn></PageHead>
    <Card pad={false}><DataTable rows={db.billingRuns} searchKeys={['id', 'month']}
      columns={[{ key: 'id', label: 'Run ID', render: (r) => <b>{r.id}</b> }, { key: 'month', label: 'Billing month', render: (r) => monthLabel(r.month) }, { key: 'runDate', label: 'Run date', render: (r) => <D d={r.runDate} /> }, { key: 'eligible', label: 'Eligible', num: true }, { key: 'separate', label: 'Separate inv.', num: true }, { key: 'consolidated', label: 'Consol. inv.', num: true }, { key: 'skipped', label: 'Skipped', num: true }, { key: 'failed', label: 'Failed', num: true, render: (r) => r.failed ? <b className="t-red">{r.failed}</b> : 0 }, { key: 'total', label: 'Invoice total', num: true, render: (r) => inr(r.total) }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> },
        { key: 'a', label: '', nosort: true, stop: true, render: (r) => <Menu items={[{ label: 'View logs', icon: 'list', onClick: () => setLogs(r) }, { label: 'Billing report', icon: 'download', onClick: () => setReport(r) }, r.failed > 0 && { label: 'Retry failed records', icon: 'refresh', onClick: () => retry(r) }]} /> }]} /></Card>
    {wiz && <BillingWizard onClose={() => setWiz(false)} />}
    {logs && <Modal open size="lg" title={`Execution log · ${logs.id}`} onClose={() => setLogs(null)}><ul className="logs">{find(db.billingRuns, logs.id).logs.map((l, i) => <li key={i} className={'lg-' + l.level}><span>{l.level.toUpperCase()}</span>{l.msg}</li>)}</ul></Modal>}
    {report && <BillingReport run={find(db.billingRuns, report.id)} onClose={() => setReport(null)} />}
  </>;
}
function BillingReport({ run, onClose }) {
  const { db, toast } = useApp(); const invs = run.invoiceIds.map((id) => find(db.invoices, id)).filter(Boolean);
  const csv = ['Invoice,Customer,Mode,Subscriptions,Subtotal,Tax,Total', ...invs.map((i) => [i.number, `"${custName(db, i.customerId)}"`, i.mode, i.subPeriods.map((s) => s.subId).join(' '), i.subtotal, i.tax, i.total].join(','))].join('\n');
  return <Modal open size="lg" title={`Billing report · ${run.id}`} sub={`${monthLabel(run.month)} · ${invs.length} invoices · ${inr(run.total)}`} onClose={onClose} footer={<><span className="grow muted sm">Download is simulated in this sandbox; copy the CSV instead.</span><Btn icon="copy" onClick={() => navigator.clipboard?.writeText(csv).then(() => toast('CSV copied'), () => toast('Copy blocked by browser', 'red'))}>Copy CSV</Btn><Btn onClick={onClose}>Close</Btn></>}>
    <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Invoice</th><th>Customer</th><th>Mode</th><th>Subscriptions</th><th className="num">Total</th></tr></thead><tbody>{invs.map((i) => <tr key={i.id}><td>{i.number}</td><td>{custName(db, i.customerId)}</td><td><Badge s={i.mode} /></td><td>{i.subPeriods.map((s) => s.subId).join(', ')}</td><td className="num">{inr(i.total, 2)}</td></tr>)}</tbody></table></div>
  </Modal>;
}

export function BillingWizard({ onClose, presetCustomer }) {
  const { db, act, open } = useApp();
  const [month, setMonth] = useState(monthKey(TODAY)); const [excluded, setExcluded] = useState([]); const [step, setStep] = useState(1); const [result, setResult] = useState(null);
  const [onlyCust, setOnlyCust] = useState(presetCustomer || '');
  const asOf = monthEnd(month + '-01');
  const onlySubIds = onlyCust ? db.subscriptions.filter((s) => s.customerId === onlyCust).map((s) => s.id) : null;
  const plan = useMemo(() => planBilling(db, { asOf, excluded, onlySubIds }), [db, asOf, excluded, onlyCust]);
  const months = [0, 1, 2].map((i) => monthKey(addMonths(monthStart(TODAY), i)));
  const run = () => { const r = act((d) => executeBilling(d, planBilling(d, { asOf, excluded, onlySubIds }), { runDate: TODAY, month }), null); setResult(r); setStep(3); };
  return <Modal open size="xl" title={step === 3 ? 'Billing run complete' : 'Monthly billing preview'} sub={step === 3 ? '' : 'Review, exclude and approve before any invoice is created.'} onClose={onClose}
    footer={step === 1 ? <><span className="grow muted sm">{plan.totals.subscriptions} subscription(s) → {plan.groups.length} invoice(s) · {inr(plan.totals.total, 2)} incl. tax</span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" disabled={!plan.groups.length} onClick={() => setStep(2)}>Continue to approval</Btn></>
      : step === 2 ? <><Btn onClick={() => setStep(1)}>Back</Btn><Btn v="primary" icon="check" onClick={run}>Approve & generate {plan.groups.length} invoice(s)</Btn></>
        : <><Btn onClick={onClose}>Close</Btn></>}>
    <ol className="stepper">{['Preview', 'Approve', 'Invoices created'].map((x, i) => <li key={x} className={i < step ? 'done' : ''}>{i + 1}. {x}</li>)}</ol>
    {step === 1 && <>
      <div className="row wrap gap mb"><Field label="Billing month"><Seg options={months.map((m) => ({ value: m, label: monthLabel(m) }))} value={month} onChange={(m) => { setMonth(m); setExcluded([]); }} /></Field>
        <Field label="Scope"><Select value={onlyCust} onChange={(e) => setOnlyCust(e.target.value)} options={[{ value: '', label: 'All customers' }, ...custOpts(db)]} /></Field></div>
      <div className="kpis kpis-sm">
        <Kpi label="Subscriptions due" value={plan.totals.subscriptions} /><Kpi label="Customers" value={plan.totals.customers} /><Kpi label="Separate invoices" value={plan.totals.separate} /><Kpi label="Consolidated invoices" value={plan.totals.consolidated} />
        <Kpi label="Subtotal" value={inr(plan.totals.subtotal)} /><Kpi label="Discounts" value={inr(plan.totals.discount)} /><Kpi label="Tax estimate" value={inr(plan.totals.tax)} /><Kpi label="Expected total" value={inr(plan.totals.total)} tone="teal" />
      </div>
      {plan.failed.length > 0 && <div className="alert a-red mt"><Icon n="alert" /><div><b>{plan.failed.length} subscription(s) need attention and will not be invoiced</b><div className="sm">Open it, set the missing detail, then use “Retry failed records” on the Billing Runs page.</div>{plan.failed.map((f) => <div key={f.subId}><a onClick={() => open('subscription', f.subId)}>{f.subId}</a> · {custName(db, f.customerId)} — {f.reason}</div>)}</div></div>}
      <h4 className="mt">Invoices to be generated</h4>
      {!plan.groups.length && <Empty icon="check" title={`Nothing left to bill for ${monthLabel(month)}`} sub={`Everything due${onlyCust ? ' for this customer' : ''} has already been invoiced, so nothing is billed twice.`} action={month !== months[2] && <Btn v="primary" onClick={() => { setMonth(months[months.indexOf(month) + 1]); setExcluded([]); }}>Preview {monthLabel(months[months.indexOf(month) + 1])}</Btn>} />}
      <div className="plan">{plan.groups.map((g) => <div key={g.key} className="plan-g">
        <div className="plan-h"><div><b>{custName(db, g.customerId)}</b> <Badge s={g.mode} /> <span className="muted sm">{g.billFreq} · GST {g.taxRate}%{g.mode === 'Consolidated' ? ` · group ${g.group}` : ''}</span></div><b>{inr(g.total, 2)}</b></div>
        {g.items.map((it) => { const s = find(db.subscriptions, it.subId); return <label key={it.subId} className="plan-i"><input type="checkbox" checked={!excluded.includes(it.subId)} onChange={(e) => setExcluded(e.target.checked ? excluded.filter((x) => x !== it.subId) : [...excluded, it.subId])} /><span className="grow">{it.subId} · {locName(db, g.customerId, s.locationId)} <span className="muted sm">{fmtShort(it.periodFrom)} – {fmtDate(it.periodTo)}{it.lines.length > 1 ? ` · ${it.lines.length} charges` : ''}</span></span><span>{inr(sum(it.lines, (l) => l.amount) - it.discount)}</span></label>; })}
      </div>)}</div>
      {plan.skipped.length > 0 && <details className="mt"><summary>{plan.skipped.length} skipped on purpose: paused, excluded, already invoiced, or contract awaiting renewal</summary><ul className="muted sm">{plan.skipped.map((s) => <li key={s.subId}>{s.subId} · {custName(db, s.customerId)} — {s.reason}</li>)}</ul></details>}
    </>}
    {step === 2 && <div className="confirmbox"><Icon n="shield" s={22} /><div><b>Approve billing for {monthLabel(month)}</b><p>{plan.groups.length} invoice(s) totalling {inr(plan.totals.total, 2)} will be created ({plan.totals.separate} separate, {plan.totals.consolidated} consolidated). Next billing dates advance, and notifications are queued in the simulated outbox. Customers set to manual approval receive draft invoices.</p><p className="muted sm">Production: this runs as a server-side scheduled job in one transaction, with a unique constraint on (subscription, billing period).</p></div></div>}
    {step === 3 && result && <>
      <div className="alert a-green"><Icon n="check" /><div><b>{result.created.length} invoice(s) created in run {result.runId}</b><div>Re-running this month will skip them automatically.</div></div></div>
      <div className="mt"><MiniInvoices rows={result.created.map((id) => find(db.invoices, id))} /></div>
    </>}
  </Modal>;
}

// ======================= Invoices list =======================
export function Invoices({ params }) {
  const { db, open, go } = useApp();
  const [tab, setTab] = useState(params?.status || 'All');
  const all = db.invoices.map((i) => ({ ...i, st: invStatus(db, i), cname: custName(db, i.customerId), bal: Math.max(0, invBalance(db, i)) }));
  const tabs = ['All', 'Draft', 'Unpaid', 'Partially Paid', 'Overdue', 'Paid', 'Cancelled'];
  const inTab = (i, t) => (t === 'All' ? true : t === 'Overdue' ? isOverdue(db, i) : i.st === t); const rows = all.filter((i) => inTab(i, tab));
  return <>
    <PageHead title="Bills / invoices" sub="Raised at each installation and renewal visit. Finalised bills are locked; use credit notes to adjust."><Btn icon="refresh" v="primary" onClick={() => go('renewals')}>Go to renewals</Btn></PageHead>
    <Tabs value={tab} onChange={setTab} tabs={tabs.map((t) => ({ key: t, label: t, count: all.filter((i) => inTab(i, t)).length }))} />
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('invoice', r.id)} searchKeys={['number', 'cname', (r) => r.subPeriods.map((s) => s.subId).join(' ')]} initialSort={{ key: 'date', dir: 'desc' }}
      filters={[{ key: 'mode', label: 'Mode', options: ['Separate', 'Consolidated'] }, { key: 'month', label: 'Month', get: (r) => monthLabel(monthKey(r.date)), options: [...new Set(all.map((i) => monthLabel(monthKey(i.date))))] }]}
      columns={[{ key: 'number', label: 'Invoice', render: (r) => <><b>{r.isOpening ? 'Opening balance' : r.number}</b>{r.taxType === 'IGST' && <span className="muted sm"> · IGST</span>}</> }, { key: 'cname', label: 'Customer' }, { key: 'mode', label: 'Mode', render: (r) => <><Badge s={r.isOpening ? 'Opening' : r.mode} tone={r.isOpening ? 'grey' : undefined} />{r.mode === 'Consolidated' && <span className="muted sm"> ×{r.subPeriods.length}</span>}</>, hideSm: true }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'due', label: 'Due', render: (r) => <D d={r.due} />, hideSm: true }, { key: 'total', label: 'Total', num: true, render: (r) => inr(r.total, 2) }, { key: 'bal', label: 'Balance', num: true, render: (r) => r.bal ? inr(r.bal, 2) : '—' }, { key: 'st', label: 'Status', render: (r) => <><Badge s={r.st} />{r.st === 'Partially Paid' && isOverdue(db, r) && <> <Badge s="Overdue" /></>}</> }]} /></Card>
  </>;
}

// ======================= Payments =======================
export function RecordPayment({ preset = {}, onClose }) {
  const { db, act } = useApp();
  const [f, setF] = useState({ customerId: preset.customerId || '', date: TODAY, method: 'UPI', amount: '', reference: '', status: 'Verified', mode: preset.invoiceId ? 'Manual' : 'Auto', notes: '', bankId: 'SBI', chequeNo: '', settle: false });
  const [alloc, setAlloc] = useState(() => preset.invoiceId ? { [preset.invoiceId]: invBalance(db, find(db.invoices, preset.invoiceId)) } : {});
  const [err, setErr] = useState({});
  const openInv = db.invoices.filter((i) => i.customerId === f.customerId && invBalance(db, i) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const outstanding = sum(openInv, (i) => invBalance(db, i));
  React.useEffect(() => { if (preset.invoiceId && f.amount === '') setF((x) => ({ ...x, amount: round2(invBalance(db, find(db.invoices, preset.invoiceId))) })); }, []);
  const setM = (m) => setF({ ...f, method: m, status: m === 'Razorpay' || m === 'Cheque' ? 'Pending Verification' : 'Verified', bankId: m === 'UPI' ? (db.bankAccounts[1] || db.bankAccounts[0]).id : db.bankAccounts[0].id });
  const shortBills = f.mode === 'Manual' ? Object.entries(alloc).filter(([id, a]) => Number(a) > 0 && invBalance(db, find(db.invoices, id)) - Number(a) > 0.5).map(([id, a]) => ({ id, rest: round2(invBalance(db, find(db.invoices, id)) - Number(a)) })) : [];
  const allocated = f.mode === 'Manual' ? round2(sum(Object.values(alloc))) : Math.min(Number(f.amount) || 0, outstanding);
  const advance = round2((Number(f.amount) || 0) - allocated);
  const save = () => {
    const e = validate(f, { customerId: { req: true }, amount: { req: true, min: 1 }, date: { req: true }, method: { req: true } });
    if (['UPI', 'Bank Transfer', 'Razorpay'].includes(f.method) && !f.reference) e.reference = 'Reference / UTR is required for online payments'; if (f.method === 'Cheque' && !f.chequeNo) e.chequeNo = 'Cheque number required';
    if (f.mode === 'Manual' && allocated > (Number(f.amount) || 0) + 0.01) e.amount = `Allocations (${inr(allocated, 2)}) exceed the amount`;
    for (const [id, a] of Object.entries(alloc)) if (f.mode === 'Manual' && a > invBalance(db, find(db.invoices, id)) + 0.01) e.amount = `Allocation to ${id} exceeds its balance`;
    setErr(e); if (Object.keys(e).length) return;
    act((d) => { const p = recordPayment(d, { ...f, reference: f.method === 'Cheque' ? `Cheque ${f.chequeNo}` : f.reference, amount: Number(f.amount), allocations: f.mode === 'Manual' ? Object.entries(alloc).map(([invoiceId, amount]) => ({ invoiceId, amount: Number(amount) || 0 })) : null }); if (f.settle) for (const sb of shortBills) { const inv = find(d.invoices, sb.id); const id = 'CN-' + String(1 + sum(d.invoices, (x) => (x.credits || []).length)).padStart(4, '0'); inv.credits.push({ id, kind: 'discount', date: f.date, amount: sb.rest, reason: `Settlement discount with ${p.id}` }); inv.history.push({ t: f.date, msg: `Balance ${inr(sb.rest, 2)} settled as discount` }); audit(d, 'Settlement discount', inv.number, inr(sb.rest, 2)); } return p; }, f.status === 'Verified' ? 'Payment recorded; invoice balances updated' : 'Payment recorded as pending verification; invoices stay unpaid until verified');
    onClose();
  };
  return <Modal open size="lg" title="Record payment" onClose={onClose} footer={<><span className="grow muted sm">{f.amount ? <>Allocated {inr(allocated, 2)}{advance > 0 && <> · <b>{inr(advance, 2)} kept as advance</b></>}</> : 'Cash, UPI, bank transfer or Razorpay'}</span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={save}>Save payment</Btn></>}>
    <div className="grid2">
      <Field label="Customer" req error={err.customerId}><Select placeholder="Select customer…" options={custOpts(db)} value={f.customerId} onChange={(e) => { setF({ ...f, customerId: e.target.value }); setAlloc({}); }} /></Field>
      <Field label="Payment date" req><DateIn value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="Method" req span={2}><Seg options={PAY_METHODS} value={f.method} onChange={setM} /></Field>
      <Field label="Amount received (₹)" req error={err.amount} hint={f.customerId ? `Outstanding ${inr(outstanding, 2)} · advance on file ${inr(customerAdvance(db, f.customerId), 2)}` : ''}><Num value={f.amount} onChange={(v) => { setF({ ...f, amount: v }); if (f.mode === 'Manual' && preset.invoiceId && Object.keys(alloc).length <= 1) setAlloc({ [preset.invoiceId]: Math.min(Number(v) || 0, round2(invBalance(db, find(db.invoices, preset.invoiceId)))) }); }} /></Field>
      {f.method === 'Cheque' ? <Field label="Cheque number" req error={err.chequeNo} hint="Stays “pending clearance” until you mark it cleared in Cash & Bank"><Input value={f.chequeNo} onChange={(e) => setF({ ...f, chequeNo: e.target.value })} /></Field> : <Field label="Reference / UTR / Razorpay ID" req={['UPI', 'Bank Transfer', 'Razorpay'].includes(f.method)} error={err.reference}><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>}
      {f.method !== 'Cash' && <Field label="Into account"><Select options={db.bankAccounts.map((b) => ({ value: b.id, label: b.name }))} value={f.bankId} onChange={(e) => setF({ ...f, bankId: e.target.value })} /></Field>}
      <Field label="Verification" hint={f.method === 'Razorpay' ? 'Online payments are not marked paid until verified against the gateway.' : ''}><Select options={[{ value: 'Verified', label: f.method === 'Cheque' ? 'Cleared' : 'Verified' }, { value: 'Pending Verification', label: f.method === 'Cheque' ? 'Pending clearance' : 'Pending verification' }]} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} /></Field>
      <Field label="Allocation"><Seg options={[{ value: 'Auto', label: 'Oldest first' }, { value: 'Manual', label: 'Choose invoices' }]} value={f.mode} onChange={(m) => setF({ ...f, mode: m })} /></Field>
    </div>
    {f.customerId && f.mode === 'Manual' && <div className="mt">{openInv.length ? <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Invoice</th><th>Due</th><th className="num">Balance</th><th className="num" style={{ width: 150 }}>Allocate</th></tr></thead><tbody>{openInv.map((i) => <tr key={i.id}><td>{i.number} <Badge s={invStatus(db, i)} /></td><td><D d={i.due} /></td><td className="num">{inr(invBalance(db, i), 2)}</td><td><Num value={alloc[i.id] ?? ''} onChange={(v) => setAlloc({ ...alloc, [i.id]: v })} /></td></tr>)}</tbody></table></div> : <p className="muted">No open invoices. The full amount will be kept as an advance.</p>}</div>}
    {shortBills.length > 0 && <label className="check settle"><input type="checkbox" checked={f.settle} onChange={(e) => setF({ ...f, settle: e.target.checked })} /><span><b>Settle the rest as discount</b> · {shortBills.map((b) => `${b.id} ${inr(b.rest, 2)}`).join(', ')} will be closed with a discount credit note</span></label>}
    <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
  </Modal>;
}

export function PaymentDrawer({ id, onClose }) {
  const { db, act, confirm, open, can } = useApp(); const p = find(db.payments, id); const [receipt, setReceipt] = useState(false);
  if (!p) return null; const c = find(db.customers, p.customerId);
  const verify = () => act((d) => { const x = find(d.payments, id); x.status = 'Verified'; x.verifiedOn = TODAY; if (x.method === 'Cheque') x.clearedOn = TODAY; for (const a of x.allocations) find(d.invoices, a.invoiceId).history.push({ t: TODAY, msg: `Payment ${id} verified: ${inr(a.amount, 2)}` }); audit(d, 'Payment verified', id, `${x.method} ${x.reference}`); }, 'Payment verified; invoice balances updated');
  const refund = async () => { if (!(await confirm({ title: `Refund ${id}?`, body: `${inr(p.amount, 2)} will be marked refunded and its allocations reversed. Linked invoices reopen.`, ok: 'Mark refunded', danger: true }))) return; act((d) => { const x = find(d.payments, id); x.status = 'Refunded'; x.refundedOn = TODAY; for (const a of x.allocations) find(d.invoices, a.invoiceId).history.push({ t: TODAY, msg: `Payment ${id} refunded; ${inr(a.amount, 2)} reopened` }); audit(d, 'Payment refunded', id, ''); }, 'Refund recorded'); };
  return <Drawer open onClose={onClose} title={id} badge={<Badge s={p.status} />} sub={`${c.name} · ${p.method}`} footer={<div className="row gap wrap">{p.status === 'Pending Verification' && <Btn v="primary" icon="check" onClick={verify}>{p.method === 'Cheque' ? 'Mark cheque cleared' : 'Mark verified'}</Btn>}{p.status === 'Pending Verification' && p.method === 'Cheque' && <Btn icon="ban" onClick={() => act((d) => { const x = find(d.payments, id); x.status = 'Bounced'; x.bouncedOn = TODAY; for (const a of x.allocations) find(d.invoices, a.invoiceId).history.push({ t: TODAY, msg: `Cheque ${x.chequeNo} bounced; bill stays unpaid` }); audit(d, 'Cheque bounced', id, x.chequeNo); }, 'Cheque marked bounced; bills stay unpaid')}>Bounced</Btn>}<Btn icon="receipt" onClick={() => setReceipt(true)}>Receipt</Btn>{p.status !== 'Refunded' && can('finance', 'full') && <Btn v="ghost" icon="undo" onClick={refund}>Refund</Btn>}</div>}>
    <KV items={[['Amount', inr(p.amount, 2)], ['Date', fmtDate(p.date)], ['Method', p.method], ['Reference', p.reference || '—'], p.method !== 'Cash' && ['Account', db.bankAccounts.find((b) => b.id === p.bankId)?.name || '—'], p.clearedOn && ['Cleared on', fmtDate(p.clearedOn)], ['Receipt no.', p.receipt], ['Unallocated (advance)', inr(payUnallocated(p), 2)], ['Notes', p.notes || '—']]} />
    <h4 className="mt">Allocations</h4>
    {p.allocations.length ? <div className="scroll"><table className="tbl tbl-d"><tbody>{p.allocations.map((a, i) => { const inv = find(db.invoices, a.invoiceId); return <tr key={i} className="clickable" onClick={() => open('invoice', a.invoiceId)}><td>{inv?.number}</td><td><Badge s={invStatus(db, inv)} /></td><td className="num">{inr(a.amount, 2)}</td></tr>; })}</tbody></table></div> : <p className="muted">Held fully as advance.</p>}
    {receipt && <Modal open title={`Receipt ${p.receipt}`} onClose={() => setReceipt(false)}><div className="paper receipt"><b>{db.settings.company.legal}</b><p className="muted sm">{db.settings.company.address}</p><h3>Payment receipt</h3><KV items={[['Received from', c.business || c.name], ['Amount', inr(p.amount, 2)], ['Mode', `${p.method} · ${p.reference}`], ['Date', fmtDate(p.date)], ['Against', p.allocations.map((a) => find(db.invoices, a.invoiceId)?.number).join(', ') || 'Advance'], ['Status', p.status]]} /></div></Modal>}
  </Drawer>;
}

export function Payments() {
  const { db, open } = useApp(); const [range, setRange] = useState('This month');
  const from = range === 'This month' ? monthStart(TODAY) : range === 'Last 30 days' ? addDays(TODAY, -30) : '2000-01-01';
  const ver = db.payments.filter((p) => p.status === 'Verified' && p.date >= from);
  const m = (k) => sum(ver.filter((p) => p.method === k), (p) => p.amount);
  const fin = db.invoices.filter((i) => i.state === 'final');
  const rows = db.payments.map((p) => ({ ...p, cname: custName(db, p.customerId), inv: p.allocations.map((a) => find(db.invoices, a.invoiceId)?.number).join(', ') }));
  return <>
    <PageHead title="Payments" sub="Online and offline collections, verification and allocation."><Seg options={['This month', 'Last 30 days', 'All time']} value={range} onChange={setRange} /><Btn v="primary" icon="plus" onClick={() => open('payment-new', {})}>Record payment</Btn></PageHead>
    <div className="kpis">
      <Kpi label="Total collected" value={inr(sum(ver, (p) => p.amount))} sub={range} tone="teal" /><Kpi label="Cash" value={inr(m('Cash'))} /><Kpi label="UPI" value={inr(m('UPI'))} /><Kpi label="Online (Razorpay)" value={inr(m('Razorpay'))} /><Kpi label="Bank transfers" value={inr(m('Bank Transfer'))} />
      <Kpi label="Pending verification" value={inr(sum(db.payments.filter((p) => p.status === 'Pending Verification'), (p) => p.amount))} sub={`${db.payments.filter((p) => p.status === 'Pending Verification').length} payment(s)`} tone="amber" />
      <Kpi label="Outstanding" value={inr(sum(fin, (i) => Math.max(0, invBalance(db, i))))} /><Kpi label="Overdue invoices" value={fin.filter((i) => isOverdue(db, i)).length} tone="red" />
    </div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => open('payment', r.id)} searchKeys={['id', 'cname', 'reference', 'inv']} initialSort={{ key: 'date', dir: 'desc' }}
      filters={[{ key: 'method', label: 'Method', options: PAY_METHODS }, { key: 'status', label: 'Status', options: ['Verified', 'Pending Verification', 'Refunded'] }]}
      columns={[{ key: 'id', label: 'Payment', render: (r) => <b>{r.id}</b> }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'cname', label: 'Customer' }, { key: 'method', label: 'Method' }, { key: 'inv', label: 'Invoices', hideSm: true, render: (r) => r.inv || <span className="muted">Advance</span> }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount, 2) }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
  </>;
}

// ======================= Outstanding =======================
export function Outstanding() {
  const { db, open, act } = useApp(); const [sel, setSel] = useState([]);
  const rows = db.invoices.filter((i) => invBalance(db, i) > 0).map((i) => ({ ...i, cname: custName(db, i.customerId), bal: invBalance(db, i), days: diffDays(TODAY, i.due), st: invStatus(db, i) }));
  const bucket = (r) => (r.days <= 0 ? 'Not yet due' : r.days <= 15 ? '1–15 days' : r.days <= 30 ? '16–30 days' : r.days <= 60 ? '31–60 days' : '60+ days');
  const buckets = ['Not yet due', '1–15 days', '16–30 days', '31–60 days', '60+ days'];
  const remind = () => act((d) => { for (const id of sel) { const i = find(d.invoices, id); const c = find(d.customers, i.customerId); i.reminders.push({ key: 'manual', date: TODAY, channel: 'WhatsApp', status: 'Queued (simulated)' }); queueMessage(d, 'WhatsApp', c.whatsapp, `Payment reminder ${i.number}: ${inr(invBalance(d, i))}`, id); } }, `${sel.length} reminder(s) queued (simulated)`) || setSel([]);
  const byCust = Object.entries(groupBy(rows, (r) => r.cname)).map(([k, v]) => ({ label: k, value: sum(v, (x) => x.bal) })).sort((a, b) => b.value - a.value).slice(0, 8);
  return <>
    <PageHead title="Outstanding payments" sub="Receivables by age. Select invoices to queue reminders." />
    <div className="kpis">{buckets.map((b) => <Kpi key={b} label={b} value={inr(sum(rows.filter((r) => bucket(r) === b), (r) => r.bal))} sub={`${rows.filter((r) => bucket(r) === b).length} invoices`} tone={b === 'Not yet due' ? undefined : b === '1–15 days' ? 'amber' : 'red'} />)}</div>
    <div className="grid-2-1">
      <Card pad={false} title="Open invoices" actions={<Btn sm icon="send" disabled={!sel.length} onClick={remind}>Remind {sel.length || ''}</Btn>}>
        <DataTable rows={rows} select selected={sel} onSelect={setSel} onRow={(r) => open('invoice', r.id)} searchKeys={['number', 'cname']} initialSort={{ key: 'days', dir: 'desc' }}
          filters={[{ key: 'age', label: 'Age', get: bucket, options: buckets }]}
          columns={[{ key: 'number', label: 'Invoice', render: (r) => <b>{r.number}</b> }, { key: 'cname', label: 'Customer' }, { key: 'due', label: 'Due', render: (r) => <D d={r.due} /> }, { key: 'days', label: 'Overdue', num: true, render: (r) => (r.days > 0 ? `${r.days} d` : '—') }, { key: 'bal', label: 'Balance', num: true, render: (r) => inr(r.bal, 2) }, { key: 'st', label: 'Status', render: (r) => <Badge s={r.st} /> }]} />
      </Card>
      <Card title="Largest balances"><HBars data={byCust} money /></Card>
    </div>
  </>;
}

// ======================= Customer ledger =======================
export function ledgerFor(db, cid) {
  const e = [];
  for (const i of db.invoices.filter((x) => x.customerId === cid && x.state === 'final')) {
    e.push({ date: i.date, ref: i.number, type: 'Invoice', desc: i.mode === 'Consolidated' ? `Consolidated · ${i.subPeriods.map((s) => `${s.subId} (${locName(db, cid, find(db.subscriptions, s.subId)?.locationId)})`).join(', ')}` : `${i.subPeriods[0]?.subId} · ${i.lines[0]?.location}`, debit: i.total, credit: 0, inv: i });
    for (const c of i.credits || []) e.push({ date: c.date, ref: c.id, type: 'Credit note', desc: `${i.number} · ${c.reason}`, debit: 0, credit: c.amount });
  }
  for (const p of db.payments.filter((x) => x.customerId === cid && x.status !== 'Pending Verification')) {
    e.push({ date: p.date, ref: p.id, type: 'Payment', desc: `${p.method} ${p.reference}${payUnallocated(p) > 0 ? ` · advance ${inr(payUnallocated(p), 2)}` : ''}`, debit: 0, credit: p.amount });
    if (p.status === 'Refunded') e.push({ date: p.refundedOn || p.date, ref: p.id + '-R', type: 'Refund', desc: 'Payment refunded', debit: p.amount, credit: 0 });
  }
  return e.sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'Invoice' ? -1 : 1));
}
export function LedgerTable({ cid, from = '2000-01-01', to = '2999-12-31' }) {
  const { db, open } = useApp(); const all = ledgerFor(db, cid);
  const opening = round2(sum(all.filter((x) => x.date < from), (x) => x.debit - x.credit));
  let bal = opening; const rows = all.filter((x) => x.date >= from && x.date <= to).map((x) => ({ ...x, bal: (bal = round2(bal + x.debit - x.credit)) }));
  return <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Date</th><th>Ref</th><th>Type</th><th className="hide-sm">Details</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead><tbody>
    <tr className="rowsub"><td colSpan="4">Opening balance</td><td /><td /><td className="num">{inr(opening, 2)}</td></tr>
    {rows.map((r, i) => <tr key={i} className={r.inv ? 'clickable' : ''} onClick={() => r.inv && open('invoice', r.inv.id)}><td><D d={r.date} /></td><td>{r.ref}</td><td>{r.type}</td><td className="hide-sm muted sm">{r.desc}</td><td className="num">{r.debit ? inr(r.debit, 2) : ''}</td><td className="num">{r.credit ? inr(r.credit, 2) : ''}</td><td className="num">{inr(r.bal, 2)}</td></tr>)}
    <tr className="rowsub"><td colSpan="4"><b>Closing balance</b> {bal < 0 && <span className="muted sm">(credit / advance)</span>}</td><td className="num">{inr(sum(rows, (r) => r.debit), 2)}</td><td className="num">{inr(sum(rows, (r) => r.credit), 2)}</td><td className="num"><b>{inr(bal, 2)}</b></td></tr>
  </tbody></table></div>;
}
export function Ledger({ params }) {
  const { db, toast } = useApp(); const [cid, setCid] = useState(params?.customerId || db.customers[0]?.id || ''); const [from, setFrom] = useState(db.books.start); const [to, setTo] = useState(TODAY); const [exp, setExp] = useState(false);
  const c = find(db.customers, cid);
  if (!c) return <><PageHead title="Customer statement" /><Card><Empty icon="users" title="No customers yet" sub="Add a customer to see their statement." /></Card></>;
  return <>
    <PageHead title="Customer ledger" sub="Account statement with invoice, payment and credit entries. Consolidated invoices keep their subscription and location breakdown."><Btn icon="download" onClick={() => setExp(true)}>Export statement</Btn></PageHead>
    <Card><div className="row wrap gap mb"><Field label="Customer"><Select options={custOpts(db)} value={cid} onChange={(e) => setCid(e.target.value)} /></Field><Field label="From"><DateIn value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><DateIn value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>
      <div className="kpis kpis-sm"><Kpi label="Outstanding" value={inr(customerOutstanding(db, cid), 2)} /><Kpi label="Advance on file" value={inr(customerAdvance(db, cid), 2)} /><Kpi label="Billing mode" value={c.billing.mode} /><Kpi label="Terms" value={`${c.billing.terms} days`} /></div>
      <LedgerTable cid={cid} from={from} to={to} /></Card>
    {exp && <PdfModal open title={`Statement · ${c.name}`} sub={`${fmtDate(from)} to ${fmtDate(to)}`} onClose={() => setExp(false)}><b>{db.settings.company.legal}</b><p className="muted sm">Statement of account for {c.business || c.name} · {fmtDate(from)} to {fmtDate(to)}</p><LedgerTable cid={cid} from={from} to={to} /></PdfModal>}
  </>;
}

// ======================= Expenses =======================
export function ExpenseForm({ onClose }) {
  const { db, act } = useApp();
  return <FormModal title="Add expense" initial={{ category: 'Fuel', date: TODAY, paidBy: 'Cash' }} onClose={onClose} ok="Save expense"
    fields={[{ k: 'title', label: 'What was it for?', req: true, span: 2, placeholder: 'e.g. Fuel – Kakkanad route' }, { k: 'amount', label: 'Amount (₹)', type: 'number', req: true, min: 1 }, { k: 'category', label: 'Category', type: 'select', options: EXPENSE_CATS.filter((c) => !c.includes('Purchases')), req: true }, { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'paidBy', label: 'Paid from', type: 'select', options: moneyOpts(db) }, { k: 'desc', label: 'Notes', span: 2 }]}
    onSave={(v) => act((d) => { const id = uid('EXP-', d.expenses, 3); d.expenses.unshift({ ...v, id, amount: Number(v.amount), status: 'Approved', employeeId: d.session.userId, receipt: '', customerId: '', jobId: '', office: '' }); audit(d, 'Expense added', id, v.title); }, 'Expense saved and posted to the books')} />;
}
export function Expenses() {
  const { db, act, confirm } = useApp(); const [form, setForm] = useState(false);
  const rows = db.expenses.filter((x) => x.status !== 'Rejected');
  const mk = monthKey(TODAY); const lm = monthKey(addMonths(monthStart(TODAY), -1));
  const cats = Object.entries(groupBy(rows.filter((x) => monthKey(x.date) >= lm), (x) => x.category)).map(([k, v]) => ({ label: k, value: sum(v, (x) => x.amount) })).sort((a, b) => b.value - a.value);
  const del = async (r) => { if (await confirm({ title: `Delete “${r.title}”?`, body: 'It is removed from the books too.', ok: 'Delete', danger: true })) act((d) => { d.expenses = d.expenses.filter((x) => x.id !== r.id); audit(d, 'Expense deleted', r.id, r.title); }, 'Expense deleted'); };
  return <>
    <PageHead title="Expenses" sub="Rent, fuel, electricity and other running costs. Salaries are in Payroll; stock buying is in Purchases."><Btn v="primary" icon="plus" onClick={() => setForm(true)}>Add expense</Btn></PageHead>
    <div className="kpis"><Kpi label={`This month · ${monthLabel(mk)}`} value={inr(sum(rows.filter((x) => monthKey(x.date) === mk), (x) => x.amount))} /><Kpi label={`Last month · ${monthLabel(lm)}`} value={inr(sum(rows.filter((x) => monthKey(x.date) === lm), (x) => x.amount))} /></div>
    <div className="grid-2-1">
      <Card pad={false}><DataTable rows={rows} searchKeys={['title', 'category']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'category', label: 'Category', options: EXPENSE_CATS }]}
        columns={[{ key: 'title', label: 'Expense', render: (r) => <b>{r.title}</b> }, { key: 'category', label: 'Category', hideSm: true }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'paidBy', label: 'Paid by', render: (r) => (r.paidBy === 'Cash' ? 'Cash' : find(db.bankAccounts, r.paidBy)?.name || r.paidBy || '—'), hideSm: true }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'a', label: '', nosort: true, stop: true, render: (r) => <Btn sm v="ghost" icon="trash" aria-label="Delete" onClick={() => del(r)} /> }]} /></Card>
      <Card title="Last two months by category"><HBars data={cats} money /></Card>
    </div>
    {form && <ExpenseForm onClose={() => setForm(false)} />}
  </>;
}
