// Business engine: billing (dual-mode, idempotent), payments, service jobs, inventory.
// Pure functions that mutate a cloned db object. In production these become server-side
// transactions (Supabase/Postgres) with unique constraints on invoice_subscriptions(subscription_id, period_key).
import { TODAY, addDays, addMonths, monthEnd, monthKey, sum, uid, round2, fmtShort, fmtDate, diffDays } from '@/lib/domain/util';

export const FREQ_MONTHS = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Annual: 12 };
export const OPEN_JOB = ['Scheduled', 'Assigned', 'Accepted', 'In Progress', 'Rescheduled'];
export const RECOVERY_OWNERSHIP = ['Company-owned (free placement)', 'Company-owned (paid rental)', 'Deposit-based placement'];

export const find = (list, id) => list.find((x) => x.id === id);
export const STATES = { '29': 'Karnataka', '32': 'Kerala', '33': 'Tamil Nadu', '27': 'Maharashtra', '07': 'Delhi', '36': 'Telangana', '37': 'Andhra Pradesh', '24': 'Gujarat', '34': 'Puducherry' };
export const custState = (c) => c?.stateCode || (c?.gstin ? c.gstin.slice(0, 2) : '29');
// Intra-state → CGST + SGST; inter-state (place of supply ≠ our state) → IGST
export const gstType = (db, c) => (custState(c) === (db.settings.company.stateCode || '29') ? 'CGST+SGST' : 'IGST');
export const hsnFor = (db, kind) => (db.settings.hsn || {})[kind === 'Machine sale' ? 'machine' : kind === 'Installation' ? 'service' : 'refill'] || '';
export const taxRateOf = (c) => (c?.billing?.tax === 'Exempt' ? 0 : c?.billing?.tax === 'GST 12%' ? 12 : 18);

export function audit(db, action, entity, detail) {
  db.audit.unshift({ id: 'AL' + String(db.audit.length + 1).padStart(5, '0'), ts: stamp(db), user: userName(db), action, entity, detail });
}
export function notify(db, type, title, body, link) {
  db.notifications.unshift({ id: 'N' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type, title, body, date: stamp(db), read: false, link });
}
export function queueMessage(db, channel, to, subject, ref) {
  db.outbox.unshift({ id: 'MSG' + String(db.outbox.length + 1).padStart(4, '0'), channel, to, subject, ref, date: stamp(db), status: 'Queued (simulated)' });
}
function stamp(db) { return db._clock || `${TODAY} ${new Date().toTimeString().slice(0, 5)}`; }
function userName(db) { return find(db.employees, db.session?.userId)?.name || 'System'; }

// ---------- Invoice / payment math (derived, never stored) ----------
export function invPaid(db, invId) {
  let p = 0;
  for (const pay of db.payments) if (pay.status === 'Verified') for (const a of pay.allocations) if (a.invoiceId === invId) p += a.amount;
  return round2(p);
}
export const invCredits = (inv) => round2(sum(inv.credits || [], (c) => c.amount));
export const invBalance = (db, inv) => (inv.state === 'cancelled' || inv.state === 'draft' ? 0 : round2(inv.total - invCredits(inv) - invPaid(db, inv.id)));
export function invStatus(db, inv) {
  if (inv.state === 'draft') return 'Draft';
  if (inv.state === 'cancelled') return 'Cancelled';
  const bal = invBalance(db, inv);
  if (bal <= 0.5) return (inv.credits || []).some((c) => c.kind === 'writeoff') ? 'Written Off' : 'Paid';
  if (invPaid(db, inv.id) + invCredits(inv) > 0) return 'Partially Paid';
  if (inv.due < TODAY) return 'Overdue';
  return 'Unpaid';
}
export const isOverdue = (db, inv) => inv.state === 'final' && invBalance(db, inv) > 0.5 && inv.due < TODAY;
export const payUnallocated = (p) => round2(p.amount - sum(p.allocations, (a) => a.amount));
export const customerAdvance = (db, cid) => round2(sum(db.payments.filter((p) => p.customerId === cid && p.status === 'Verified'), payUnallocated));
export const customerOutstanding = (db, cid) => round2(sum(db.invoices.filter((i) => i.customerId === cid), (i) => Math.max(0, invBalance(db, i))));

// ---------- Subscription charges ----------
export function subCycleLines(db, sub, periodFrom, periodTo) {
  const plan = find(db.plans, sub.planId); const fr = find(db.products, sub.fragranceId);
  const loc = find(db.customers, sub.customerId)?.locations.find((l) => l.id === sub.locationId);
  const base = { subId: sub.id, location: loc?.name || '—', periodKey: periodFrom, periodFrom, periodTo };
  const lines = [];
  lines.push({ ...base, kind: 'Subscription', desc: `${plan?.name || 'Custom plan'} · ${fr?.name || '—'} · ${sub.bottles} bottles / ${sub.devices} devices`, qty: 1, rate: sub.amount, amount: sub.amount });
  if (sub.rental > 0) lines.push({ ...base, kind: 'Device rental', desc: `Device rental (${sub.devices} device${sub.devices > 1 ? 's' : ''})`, qty: 1, rate: sub.rental, amount: sub.rental });
  if (sub.maintenance > 0) lines.push({ ...base, kind: 'Maintenance', desc: 'Maintenance charge', qty: 1, rate: sub.maintenance, amount: sub.maintenance });
  if (sub.extraBottles > 0) lines.push({ ...base, kind: 'Additional bottles', desc: `Additional bottles × ${sub.extraBottles}`, qty: sub.extraBottles, rate: sub.extraBottleRate, amount: sub.extraBottles * sub.extraBottleRate });
  if (!sub.setup.billed && sub.setup.final > 0) lines.push({ ...base, kind: 'Setup fee', oneTime: 'setup', desc: `Setup fee (list ${sub.setup.original}, discount ${sub.setup.discount})`, qty: 1, rate: sub.setup.final, amount: sub.setup.final });
  if (!sub.install.billed && sub.install.final > 0) lines.push({ ...base, kind: 'Installation', oneTime: 'install', desc: 'Installation charge', qty: 1, rate: sub.install.final, amount: sub.install.final });
  for (const oc of sub.oneTime || []) if (!oc.billed) lines.push({ ...base, kind: 'One-time', oneTimeId: oc.id, desc: oc.desc, qty: 1, rate: oc.amount, amount: oc.amount });
  return { lines, discount: sub.discount || 0 };
}

// ---------- Billing plan (preview) ----------
// asOf: last date for which nextBill is considered due. Returns everything needed to preview and to execute.
export function planBilling(db, { asOf, excluded = [], onlySubIds = null }) {
  const out = { asOf, considered: [], skipped: [], failed: [], groups: [] };
  const groupMap = new Map();
  const custById = Object.fromEntries(db.customers.map((c) => [c.id, c]));
  for (const sub of db.subscriptions) {
    if (onlySubIds && !onlySubIds.includes(sub.id)) continue;
    if (['Expired', 'Cancelled', 'Draft', 'Pending Approval'].includes(sub.status)) continue;
    if (!sub.nextBill || sub.nextBill > asOf) continue;
    const cust = custById[sub.customerId];
    const months = FREQ_MONTHS[sub.billFreq] || 1;
    const from = sub.nextBill; const to = addDays(addMonths(from, months), -1);
    const key = `${sub.id}|${from}`;
    out.considered.push(sub.id);
    if (sub.status === 'Paused' || sub.status === 'Suspended') { out.skipped.push({ subId: sub.id, customerId: sub.customerId, reason: `Subscription ${sub.status.toLowerCase()}` }); continue; }
    if (excluded.includes(sub.id)) { out.skipped.push({ subId: sub.id, customerId: sub.customerId, reason: 'Excluded by administrator' }); continue; }
    if (db.billed[key]) { out.skipped.push({ subId: sub.id, customerId: sub.customerId, reason: `Already invoiced for ${fmtShort(from)} period (${db.billed[key]})` }); continue; }
    if (sub.end && from > sub.end) { out.skipped.push({ subId: sub.id, customerId: sub.customerId, reason: `Contract ended ${fmtDate(sub.end)}; renewal required` }); continue; }
    if (!cust || !cust.locations.find((l) => l.id === sub.locationId)) { out.failed.push({ subId: sub.id, customerId: sub.customerId, reason: 'Service location missing on customer record' }); continue; }
    if (!(sub.amount > 0)) { out.failed.push({ subId: sub.id, customerId: sub.customerId, reason: 'No recurring billing amount configured' }); continue; }
    const { lines, discount } = subCycleLines(db, sub, from, to);
    const tax = taxRateOf(cust);
    const consolidated = cust.billing.mode === 'Consolidated';
    // Only compatible subscriptions share an invoice: same customer, billing group, frequency, tax treatment and currency.
    const gk = consolidated ? `C|${cust.id}|${sub.billingGroup || 'Default'}|${sub.billFreq}|${tax}|${cust.billing.currency}` : `S|${sub.id}`;
    if (!groupMap.has(gk)) groupMap.set(gk, { key: gk, customerId: cust.id, mode: consolidated ? 'Consolidated' : 'Separate', billFreq: sub.billFreq, group: sub.billingGroup || 'Default', taxRate: tax, items: [] });
    groupMap.get(gk).items.push({ subId: sub.id, periodKey: from, periodFrom: from, periodTo: to, lines, discount });
  }
  for (const g of groupMap.values()) {
    g.subtotal = round2(sum(g.items, (it) => sum(it.lines, (l) => l.amount)));
    g.discount = round2(sum(g.items, (it) => it.discount));
    g.tax = round2(((g.subtotal - g.discount) * g.taxRate) / 100);
    g.total = round2(g.subtotal - g.discount + g.tax);
    out.groups.push(g);
  }
  out.groups.sort((a, b) => a.customerId.localeCompare(b.customerId));
  out.totals = {
    subscriptions: sum(out.groups, (g) => g.items.length), customers: new Set(out.groups.map((g) => g.customerId)).size,
    separate: out.groups.filter((g) => g.mode === 'Separate').length, consolidated: out.groups.filter((g) => g.mode === 'Consolidated').length,
    subtotal: round2(sum(out.groups, (g) => g.subtotal)), discount: round2(sum(out.groups, (g) => g.discount)), tax: round2(sum(out.groups, (g) => g.tax)), total: round2(sum(out.groups, (g) => g.total)),
  };
  return out;
}

export function nextInvoiceNumber(db, date) {
  const s = db.settings.billing; const n = s.nextNumber; s.nextNumber += 1;
  return `${s.prefix}-${date.slice(0, 4)}-${String(n).padStart(4, '0')}`;
}

// ---------- Billing run execution (idempotent) ----------
export function executeBilling(db, plan, { runDate = TODAY, month, retryOf = null } = {}) {
  const runId = retryOf || uid('BR-', db.billingRuns, 4);
  const logs = [];
  const log = (level, msg) => logs.push({ t: runDate, level, msg });
  log('info', `Scheduler started for ${month ? month : 'ad-hoc'} · due on or before ${fmtDate(plan.asOf)}`);
  log('info', `${plan.considered.length} subscription(s) found due; ${plan.skipped.length} skipped, ${plan.failed.length} failed validation`);
  const created = [];
  for (const g of plan.groups) {
    // Re-check idempotency inside the "transaction": a retried run must not duplicate.
    const fresh = g.items.filter((it) => !db.billed[`${it.subId}|${it.periodKey}`]);
    if (fresh.length < g.items.length) log('warn', `Duplicate protection: ${g.items.length - fresh.length} subscription-period(s) already invoiced, skipped`);
    if (!fresh.length) continue;
    const cust = find(db.customers, g.customerId);
    const subtotal = round2(sum(fresh, (it) => sum(it.lines, (l) => l.amount)));
    const discount = round2(sum(fresh, (it) => it.discount));
    const tax = round2(((subtotal - discount) * g.taxRate) / 100);
    const number = nextInvoiceNumber(db, runDate);
    const inv = {
      id: number, number, customerId: g.customerId, mode: g.mode, billingGroup: g.group, billFreq: g.billFreq, date: runDate,
      due: addDays(runDate, cust.billing.terms), lines: fresh.flatMap((it) => it.lines), subPeriods: fresh.map((it) => ({ subId: it.subId, periodKey: it.periodKey, periodFrom: it.periodFrom, periodTo: it.periodTo })),
      subtotal, discount, taxRate: g.taxRate, tax, total: round2(subtotal - discount + tax), currency: cust.billing.currency,
      state: cust.billing.manualApproval ? 'draft' : 'final', runId, credits: [], reminders: [], sent: [],
      history: [{ t: runDate, msg: `Generated by billing run ${runId} (${g.mode.toLowerCase()} mode)` }],
    };
    db.invoices.unshift(inv); created.push(inv.id);
    for (const it of fresh) {
      db.billed[`${it.subId}|${it.periodKey}`] = inv.id;
      const sub = find(db.subscriptions, it.subId);
      sub.nextBill = addMonths(it.periodFrom, FREQ_MONTHS[sub.billFreq] || 1);
      for (const l of it.lines) {
        if (l.oneTime === 'setup') sub.setup.billed = true;
        if (l.oneTime === 'install') sub.install.billed = true;
        if (l.oneTimeId) { const oc = (sub.oneTime || []).find((o) => o.id === l.oneTimeId); if (oc) oc.billed = true; }
      }
    }
    log('ok', `${inv.number} · ${cust.name} · ${g.mode} · ${fresh.length} subscription(s) · ₹${inv.total.toLocaleString('en-IN')}${inv.state === 'draft' ? ' · awaiting manual approval' : ''}`);
    if (inv.state === 'final') {
      const ch = cust.billing.delivery;
      if (ch === 'WhatsApp' || ch === 'WhatsApp + Email') queueMessage(db, 'WhatsApp', cust.whatsapp, `Invoice ${inv.number} ₹${inv.total.toLocaleString('en-IN')}`, inv.id);
      if (ch === 'Email' || ch === 'WhatsApp + Email') queueMessage(db, 'Email', cust.billing.contactEmail || cust.email, `Invoice ${inv.number}`, inv.id);
    }
  }
  for (const s of plan.skipped) log('skip', `${s.subId} skipped: ${s.reason}`);
  for (const f of plan.failed) log('error', `${f.subId} failed: ${f.reason}`);
  log('info', `Next billing dates updated · ${created.length} invoice(s) created · notifications queued (simulated)`);
  const invs = created.map((id) => find(db.invoices, id));
  const rec = {
    id: runId, month: month || monthKey(runDate), runDate, asOf: plan.asOf,
    eligible: plan.considered.length, separate: invs.filter((i) => i.mode === 'Separate').length, consolidated: invs.filter((i) => i.mode === 'Consolidated').length,
    skipped: plan.skipped.length, failed: plan.failed.length, failedSubs: plan.failed.map((f) => f.subId), total: round2(sum(invs, (i) => i.total)),
    status: plan.failed.length ? 'Completed with errors' : 'Completed', invoiceIds: created, logs,
  };
  const existing = find(db.billingRuns, runId);
  if (existing) {
    existing.logs.push(...logs.map((l) => ({ ...l, msg: '[retry] ' + l.msg })));
    existing.invoiceIds.push(...created); existing.separate += rec.separate; existing.consolidated += rec.consolidated; existing.total = round2(existing.total + rec.total);
    existing.failed = rec.failed; existing.failedSubs = rec.failedSubs; existing.status = rec.failed ? 'Completed with errors' : 'Completed';
  } else db.billingRuns.unshift(rec);
  if (created.length) notify(db, 'Invoice generated', `${created.length} invoice(s) generated`, `Billing run ${runId} · ₹${rec.total.toLocaleString('en-IN')}`, { page: 'billing-runs' });
  return { runId, created };
}

// ---------- Payments ----------
// Allocates to the listed invoices (or oldest open first); remainder stays as advance.
export function recordPayment(db, { customerId, amount, method, reference, date, status, allocations, notes, bankId, chequeNo }) {
  amount = round2(Number(amount));
  let allocs = [];
  if (allocations && allocations.length) allocs = allocations.filter((a) => a.amount > 0).map((a) => ({ invoiceId: a.invoiceId, amount: round2(a.amount) }));
  else {
    let left = amount;
    const open = db.invoices.filter((i) => i.customerId === customerId && invBalance(db, i) > 0).sort((a, b) => a.date.localeCompare(b.date));
    for (const inv of open) { if (left <= 0) break; const take = Math.min(left, invBalance(db, inv)); allocs.push({ invoiceId: inv.id, amount: round2(take) }); left = round2(left - take); }
  }
  const id = uid('PAY-', db.payments, 4);
  const p = { id, date, customerId, method, amount, reference: reference || '', status, allocations: allocs, notes: notes || '', receipt: 'RCPT-' + id.slice(4), bankId: method === 'Cash' ? null : bankId || db.bankAccounts?.[0]?.id || null, chequeNo: chequeNo || '' };
  db.payments.unshift(p);
  const c = find(db.customers, customerId);
  for (const a of allocs) { const inv = find(db.invoices, a.invoiceId); inv.history.push({ t: date, msg: `Payment ${id} ${status === 'Verified' ? 'allocated' : 'recorded (pending verification)'}: ₹${a.amount.toLocaleString('en-IN')} via ${method}` }); }
  notify(db, 'Payment received', `${inr0(amount)} from ${c?.name}`, `${method} · ${status}`, { page: 'payments' });
  audit(db, 'Payment recorded', id, `${c?.name} ${inr0(amount)} via ${method} (${status})`);
  return p;
}
const inr0 = (n) => '₹' + Number(n).toLocaleString('en-IN');

// ---------- Service jobs ----------
export const intervalLabel = (iv) => (iv.unit === 'months' ? (iv.n === 1 ? 'Monthly' : `Every ${iv.n} months`) : `Every ${iv.n} days`);
export const nextByInterval = (d, iv) => (iv.unit === 'months' ? addMonths(d, iv.n) : addDays(d, iv.n));

export function generateServiceJobs(db, horizon) {
  const made = [];
  for (const sub of db.subscriptions) {
    if (sub.status !== 'Active' || !sub.nextReplace) continue;
    let guard = 0;
    while (sub.nextReplace <= horizon && guard++ < 6) {
      const exists = db.jobs.some((j) => j.subId === sub.id && j.type === 'Replacement' && j.dueDate === sub.nextReplace);
      if (!exists) {
        const cust = find(db.customers, sub.customerId); const loc = cust.locations.find((l) => l.id === sub.locationId);
        const emp = loc?.technician || sub.employeeId;
        const job = newJob(db, { type: 'Replacement', customerId: sub.customerId, locationId: sub.locationId, subId: sub.id, date: sub.nextReplace, dueDate: sub.nextReplace, expected: sub.bottles, employeeId: emp, status: emp ? 'Assigned' : 'Scheduled', priority: cust.type === 'Hospital / Clinic' || cust.type === 'Hotel' ? 'High' : 'Normal', notes: '' });
        made.push(job.id);
      }
      sub.nextReplace = nextByInterval(sub.nextReplace, sub.replaceEvery);
    }
  }
  return made;
}
export function newJob(db, j) {
  const id = uid('JOB-', db.jobs, 4);
  const job = { id, actual: null, photos: { before: false, after: false }, confirmation: '', failReason: '', log: [{ t: stamp(db), msg: `Created (${j.type})` }], ...j };
  db.jobs.unshift(job); return job;
}
export function completeJob(db, job, { actual, confirmation, photos, notes, productId }) {
  job.status = 'Completed'; job.actual = actual; job.confirmation = confirmation; job.photos = photos; job.completedAt = stamp(db);
  if (notes) job.notes = notes;
  job.log.push({ t: stamp(db), msg: `Completed · ${actual} bottle(s) used · confirmed by ${confirmation}` });
  // Stock is only deducted here, on confirmed completion.
  if (actual > 0 && productId) {
    const pr = find(db.products, productId);
    pr.stock -= actual;
    db.movements.unshift({ id: uid('SM-', db.movements, 4), productId, qty: -actual, type: job.type === 'Installation' ? 'Allocation (installation)' : 'Bottle replacement', jobId: job.id, customerId: job.customerId, employeeId: job.employeeId, date: TODAY, notes: `Confirmed usage on ${job.id}` });
    if (pr.stock <= pr.min) notify(db, 'Low stock', `${pr.name} is low`, `${pr.stock} left (min ${pr.min})`, { page: 'bottle-inventory' });
  }
  if (job.subId) { const sub = find(db.subscriptions, job.subId); if (sub) { sub.lastReplace = TODAY; } }
  notify(db, 'Service completed', `${job.id} completed`, `${find(db.customers, job.customerId)?.name}`, { page: 'service-history' });
  audit(db, 'Service job completed', job.id, `${actual} bottle(s) used`);
}

// ---------- Subscription cancellation ----------
export function cancelSubscription(db, sub, reason, opts = {}) {
  const prev = sub.status;
  sub.status = 'Cancelled'; sub.cancelledOn = TODAY; sub.cancelReason = reason; sub.nextBill = null; sub.nextReplace = null;
  sub.history.push({ t: TODAY, action: 'Cancelled', detail: `${prev} → Cancelled. ${reason}. Future billing and replacements stopped.`, by: userName(db) });
  const results = [];
  for (const j of db.jobs) if (j.subId === sub.id && OPEN_JOB.includes(j.status) && j.type === 'Replacement') { j.status = 'Cancelled'; j.log.push({ t: TODAY, msg: 'Cancelled: subscription cancelled' }); }
  for (const d of db.devices.filter((x) => x.subId === sub.id)) {
    if (RECOVERY_OWNERSHIP.includes(d.ownership)) {
      const job = newJob(db, { type: 'Device Recovery', customerId: sub.customerId, locationId: sub.locationId, subId: sub.id, deviceId: d.id, date: addDays(TODAY, 3), dueDate: addDays(TODAY, 3), expected: 0, employeeId: d.technician || sub.employeeId, status: 'Assigned', priority: 'Normal', notes: `Recover ${d.id} (${d.ownership})${d.ownership === 'Deposit-based placement' ? ' · refund deposit after inspection' : ''}` });
      results.push({ device: d.id, ownership: d.ownership, action: `Recovery job ${job.id} created` });
    } else if (d.ownership === 'Customer-owned') {
      results.push({ device: d.id, ownership: d.ownership, action: 'No recovery: device belongs to customer' });
    } else {
      const t = { id: uid('TSK-', db.tasks, 3), title: `Confirm ownership of ${d.id} at ${find(db.customers, sub.customerId)?.name}`, assignee: 'E002', due: addDays(TODAY, 2), status: 'To do', priority: 'High', related: sub.id };
      db.tasks.unshift(t);
      results.push({ device: d.id, ownership: d.ownership, action: `Ownership unknown: task ${t.id} created to confirm before recovery` });
    }
  }
  let credit = null;
  if (opts.prorate) {
    const key = Object.keys(db.billed).filter((k) => k.startsWith(sub.id + '|')).sort().pop();
    const inv = key && find(db.invoices, db.billed[key]); const sp = inv?.subPeriods.find((x) => x.subId === sub.id);
    if (inv && inv.state === 'final' && sp && sp.periodTo > TODAY && sp.periodFrom <= TODAY) {
      const days = diffDays(sp.periodTo, sp.periodFrom) + 1; const unused = diffDays(sp.periodTo, TODAY);
      const base = sum(inv.lines.filter((l) => l.subId === sub.id && !l.oneTime && !l.oneTimeId), (l) => l.amount);
      const amt = round2((base * unused / days) * (1 + inv.taxRate / 100));
      if (amt > 0) { const id = 'CN-' + String(1 + sum(db.invoices, (x) => (x.credits || []).length)).padStart(4, '0'); inv.credits.push({ id, date: TODAY, amount: amt, reason: `Cancellation: ${unused} unused days of ${sub.id}` }); inv.history.push({ t: TODAY, msg: `Credit note ${id}: ₹${amt.toLocaleString('en-IN')} for ${unused} unused days (${sub.id} cancelled)` }); credit = `Credit note ${id} for ₹${amt.toLocaleString('en-IN')} on ${inv.number} (${unused} of ${days} days unused)`; }
    } else credit = 'No credit needed: the current period was not invoiced or has ended';
  }
  audit(db, 'Subscription cancelled', sub.id, reason);
  return { devices: results, credit };
}

/** Monthly recurring value of a site: machines × refill rate (+ rental if any). */
export const mrrOf = (s) => (s.devices || 0) * (s.rate || 0) + (s.machine?.mode === 'Rental' ? s.rental || 0 : 0);
