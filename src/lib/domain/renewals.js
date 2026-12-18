// Client workflow: monthly renewal visits. A site is installed on day D; every month on day D a renewal
// (refill) is due. The bill is raised when the visit is completed, at that visit's refill rate, and the
// technician records whether the customer paid now (fully / partly) or took it on credit.
import { TODAY, addDays, addMonths, sum, round2, uid, fmtDate, monthKey } from '@/lib/domain/util';
import { find, newJob, notify, audit, recordPayment, nextInvoiceNumber, taxRateOf, OPEN_JOB, gstType, custState, STATES, hsnFor } from '@/lib/domain/engine';

export const MACHINE_MODES = ['Free', 'Sold', 'Rental'];
export const isOpen = (j) => OPEN_JOB.includes(j.status);
export const isVisit = (j) => j.type === 'Renewal' || j.type === 'Installation';
export function visitState(j, today = TODAY) {
  if (j.status === 'Completed') return (j.completedOn || j.date) > j.dueDate ? 'Completed late' : 'Completed';
  if (j.status === 'Cancelled') return 'Cancelled';
  if (j.dueDate < today) return 'Overdue';
  if (j.dueDate === today) return 'Due today';
  return 'Upcoming';
}
export const daysLate = (j, today = TODAY) => Math.max(0, Math.round((new Date((j.status === 'Completed' ? j.completedOn || j.date : today) + 'T00:00:00Z') - new Date(j.dueDate + 'T00:00:00Z')) / 86400000));
export const visitValue = (sub) => round2((sub?.devices || 0) * (sub?.rate || 0) + (sub?.machine?.mode === 'Rental' ? sub.rental || 0 : 0));

// Create the renewal job for every active site whose renewal date falls on/before the horizon.
// The schedule stays anchored to the installation day even when a visit happens late.
export function ensureRenewalJobs(db, horizon) {
  const made = [];
  for (const s of db.subscriptions) {
    if (s.status !== 'Active' || !s.nextReplace) continue;
    let guard = 0;
    while (s.nextReplace <= horizon && guard++ < 4) {
      if (!db.jobs.some((j) => j.subId === s.id && j.type === 'Renewal' && j.dueDate === s.nextReplace)) {
        const loc = find(db.customers, s.customerId)?.locations.find((l) => l.id === s.locationId);
        const emp = loc?.technician || s.employeeId || null;
        made.push(newJob(db, { type: 'Renewal', customerId: s.customerId, locationId: s.locationId, subId: s.id, date: s.nextReplace, dueDate: s.nextReplace, expected: s.bottles, employeeId: emp, status: emp ? 'Assigned' : 'Scheduled', priority: 'Normal', notes: '' }).id);
      }
      s.nextReplace = addMonths(s.nextReplace, 1);
    }
  }
  return made;
}

// Complete a renewal or installation visit: deduct refills + free batteries, raise the bill,
// record what the customer paid at the visit (the rest stays as customer credit).
export function completeVisit(db, job, o) {
  const sub = find(db.subscriptions, job.subId); const cust = find(db.customers, job.customerId);
  const date = o.date || TODAY; const rate = Number(o.rate) || 0; const qty = Number(o.qty) || 0;
  job.status = 'Completed'; job.completedOn = date; job.completedAt = date; job.actual = qty; job.batteries = Number(o.batteries) || 0;
  job.confirmation = o.confirmation || ''; job.photos = { before: true, after: true }; if (o.employeeId) job.employeeId = o.employeeId; if (o.notes) job.notes = o.notes;
  const mv = (productId, q, type, notes) => { if (!q || !productId) return; const p = find(db.products, productId); p.stock -= q; db.movements.unshift({ id: uid('SM-', db.movements, 4), productId, qty: -q, type, jobId: job.id, customerId: job.customerId, employeeId: job.employeeId, date, notes }); if (p.stock <= p.min) notify(db, 'Low stock', `${p.name} is low`, `${p.stock} left (min ${p.min})`, { page: 'bottle-inventory' }); };
  mv(o.productId, qty, job.type === 'Installation' ? 'Allocation (installation)' : 'Bottle replacement', `${job.type} ${job.id}`);
  mv(o.batteryId, job.batteries, 'Battery (free)', `Free battery · ${job.id}`);
  if (job.type === 'Installation' && sub) mv(sub.machineId || 'MAC01', sub.devices, sub.machine?.mode === 'Sold' ? 'Machine sold' : 'Machine given free', `${sub.devices} machine(s) · ${job.id}`);
  // ---- the bill ----
  const loc = cust.locations.find((l) => l.id === job.locationId)?.name || '';
  const base = { subId: sub?.id, location: loc, periodKey: job.dueDate, periodFrom: job.dueDate, periodTo: addDays(addMonths(job.dueDate, 1), -1) };
  const lines = [];
  if (qty && rate) lines.push({ ...base, kind: 'Refill', desc: `${job.type === 'Installation' ? 'First refill' : `Renewal ${monthKey(job.dueDate)}`} · ${find(db.products, o.productId)?.name || ''}`, qty, rate, amount: round2(qty * rate) });
  if (sub?.machine?.mode === 'Rental' && sub.rental && job.type === 'Renewal') lines.push({ ...base, kind: 'Device rental', desc: 'Machine rental', qty: 1, rate: sub.rental, amount: sub.rental });
  if (job.type === 'Installation' && sub?.machine?.mode === 'Sold' && sub.machine.price) lines.push({ ...base, kind: 'Machine sale', desc: `Machine charged · ${find(db.products, sub.machineId)?.name || 'diffuser'}`, qty: sub.devices, rate: sub.machine.price, amount: sub.machine.price * sub.devices });
  if (job.type === 'Installation' && sub?.install?.final) lines.push({ ...base, kind: 'Installation', desc: 'Installation charge', qty: 1, rate: sub.install.final, amount: sub.install.final });
  let inv = null;
  if (lines.length) {
    for (const l of lines) l.hsn = hsnFor(db, l.kind);
    const subtotal = round2(sum(lines, (l) => l.amount)); const taxRate = taxRateOf(cust); const tax = round2((subtotal * taxRate) / 100);
    const number = nextInvoiceNumber(db, date);
    inv = { id: number, number, customerId: cust.id, mode: 'Separate', date, due: addDays(date, cust.billing.terms || 0), lines, subPeriods: [{ subId: sub?.id, periodKey: job.dueDate, periodFrom: job.dueDate, periodTo: base.periodTo }], subtotal, discount: 0, taxRate, tax, total: round2(subtotal + tax), currency: 'INR', taxType: gstType(db, cust), pos: `${custState(cust)}-${STATES[custState(cust)] || ''}`, state: 'final', jobId: job.id, credits: [], reminders: [], sent: [], history: [{ t: date, msg: `Raised on completion of ${job.type.toLowerCase()} ${job.id}` }] };
    db.invoices.unshift(inv); if (sub) db.billed[`${sub.id}|${job.dueDate}`] = inv.id; job.invoiceId = inv.id;
  }
  // ---- rate & schedule ----
  if (sub) {
    if (o.updateRate && rate && rate !== sub.rate) { (sub.rateHistory = sub.rateHistory || []).push({ from: date, rate, prev: sub.rate }); sub.history.push({ t: date, action: 'Refill rate changed', detail: `₹${sub.rate} → ₹${rate} per refill from ${fmtDate(date)}`, by: 'Rajesh Menon' }); sub.rate = rate; sub.amount = round2(sub.bottles * rate); }
    sub.lastReplace = date;
    if (job.type === 'Installation') { sub.status = 'Active'; sub.installedOn = date; sub.billingDay = +date.slice(8, 10); sub.nextReplace = addMonths(date, 1); sub.history.push({ t: date, action: 'Installed', detail: `Monthly renewal every ${+date.slice(8, 10)}th from ${fmtDate(sub.nextReplace)}`, by: 'Rajesh Menon' }); }
  }
  // ---- payment at the visit ----
  let paid = 0;
  if (inv && o.payMode !== 'Not paid' && Number(o.payAmount) > 0) {
    paid = round2(Number(o.payAmount));
    const prevOpen = db.invoices.filter((i) => i.customerId === cust.id && i.id !== inv.id && i.state === 'final');
    const allocs = [{ invoiceId: inv.id, amount: Math.min(paid, inv.total) }];
    let extra = round2(paid - allocs[0].amount);
    if (extra > 0) for (const i of prevOpen.sort((a, b) => a.date.localeCompare(b.date))) { const bal = round2(i.total - sum(i.credits || [], (c) => c.amount) - sum(db.payments.filter((p) => p.status === 'Verified').flatMap((p) => p.allocations.filter((a) => a.invoiceId === i.id)), (a) => a.amount)); if (bal <= 0 || extra <= 0) continue; const take = Math.min(bal, extra); allocs.push({ invoiceId: i.id, amount: round2(take) }); extra = round2(extra - take); }
    recordPayment(db, { customerId: cust.id, amount: paid, bankId: o.bankId, chequeNo: o.chequeNo || (o.method === 'Cheque' ? o.reference : undefined), method: o.method || 'Cash', reference: o.reference || (o.method === 'Cash' ? 'Collected at visit' : ''), date, status: o.method === 'Razorpay' || o.method === 'Cheque' ? 'Pending Verification' : 'Verified', allocations: allocs, notes: `Collected at ${job.type.toLowerCase()} ${job.id}` });
  }
  job.payment = !inv ? 'No charge' : paid >= inv.total - 0.5 ? 'Paid' : paid > 0 ? 'Part paid' : 'Credit';
  job.log.push({ t: date, msg: `Completed · ${qty} refill(s) @ ₹${rate} · ${job.batteries} free batteries · ${job.payment}${inv ? ` · bill ${inv.number} ₹${inv.total.toLocaleString('en-IN')}` : ''}` });
  notify(db, 'Service completed', `${job.type} done · ${cust.name}`, `${job.payment}${inv ? ' · ' + inv.number : ''}`, { page: 'renewals' });
  audit(db, `${job.type} completed`, job.id, `${cust.name} · ${job.payment}`);
  return inv?.id || null;
}
