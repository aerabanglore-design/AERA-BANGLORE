// Double-entry books derived from operational records. Every statement (P&L, balance sheet,
// cash flow, GST, trial balance) is computed from this one journal, so they always agree.
// Production: these become posted journal rows written in the same DB transaction as the source record.
import { TODAY, addDays, addMonths, monthEnd, monthKey, monthStart, sum, round2, diffDays } from '@/lib/domain/util';
import { find } from '@/lib/domain/engine';

export let COA = [
  ['1000', 'Cash in hand', 'asset', 'Current assets'], ['1010', 'Bank – current account', 'asset', 'Current assets'], ['1100', 'Trade receivables', 'asset', 'Current assets'],
  ['1200', 'Stock – machines, refills, batteries', 'asset', 'Current assets'], ['1300', 'GST input credit', 'asset', 'Current assets'], ['1400', 'Staff salary advances', 'asset', 'Current assets'],
  ['1500', 'Machines (at cost)', 'asset', 'Fixed assets'], ['1510', 'Less: accumulated depreciation', 'asset', 'Fixed assets'],
  ['2000', 'Trade payables (suppliers)', 'liability', 'Current liabilities'], ['2100', 'GST output payable', 'liability', 'Current liabilities'], ['2200', 'Customer advances', 'liability', 'Current liabilities'], ['2300', 'Customer security deposits', 'liability', 'Current liabilities'],
  ['3000', "Owner's capital & reserves", 'equity', 'Equity'],
  ['4000', 'Refill charges', 'income', 'Revenue from operations'], ['4060', 'Machine sales', 'income', 'Revenue from operations'], ['4010', 'Device rental', 'income', 'Revenue from operations'], ['4020', 'Additional bottles', 'income', 'Revenue from operations'], ['4030', 'Maintenance charges', 'income', 'Revenue from operations'], ['4040', 'Installation charges', 'income', 'Revenue from operations'], ['4050', 'Other one-time charges', 'income', 'Revenue from operations'],
  ['4090', 'Less: discounts allowed', 'income', 'Revenue from operations'], ['4095', 'Less: credit notes', 'income', 'Revenue from operations'], ['4100', 'Stock adjustment gains', 'income', 'Other income'],
  ['5000', 'Refills consumed', 'expense', 'Cost of services'], ['5010', 'Batteries given free', 'expense', 'Cost of services'], ['5020', 'Cost of machines sold', 'expense', 'Cost of services'], ['5030', 'Machines given free', 'expense', 'Cost of services'],
  ['6000', 'Salaries & wages', 'expense', 'Operating expenses'], ['6010', 'Office rent', 'expense', 'Operating expenses'], ['6020', 'Fuel', 'expense', 'Operating expenses'], ['6030', 'Travel', 'expense', 'Operating expenses'], ['6040', 'Utilities', 'expense', 'Operating expenses'], ['6050', 'Marketing', 'expense', 'Operating expenses'], ['6060', 'Repairs & maintenance', 'expense', 'Operating expenses'], ['6070', 'Employee expenses', 'expense', 'Operating expenses'], ['6080', 'Stock write-offs', 'expense', 'Operating expenses'], ['6090', 'Other expenses', 'expense', 'Operating expenses'],
  ['6500', 'Depreciation on machines', 'expense', 'Depreciation'],
].map(([code, name, type, group]) => ({ code, name, type, group }));
export const ACC = Object.fromEntries(COA.map((a) => [a.code, a]));
const LINE_ACC = { Refill: '4000', 'Machine sale': '4060', Subscription: '4000', 'Device rental': '4010', 'Additional bottles': '4020', Maintenance: '4030', 'Setup fee': '4040', Installation: '4040', 'One-time': '4050' };
const EXP_ACC = { 'Office Rent': '6010', Fuel: '6020', Travel: '6030', Utilities: '6040', Marketing: '6050', Maintenance: '6060', 'Employee Expenses': '6070', Other: '6090' };
const CASH_CATS = ['Fuel', 'Travel', 'Employee Expenses'];
const DEP_MONTHS = 36;

// Bank accounts are dynamic: first bank → 1010, second → 1011 …
export function syncChart(db) {
  const banks = db.bankAccounts || [{ id: 'BANK', name: 'Bank – current account' }];
  for (let i = COA.length - 1; i >= 0; i--) if (/^101\d$/.test(COA[i].code)) { delete ACC[COA[i].code]; COA.splice(i, 1); }
  const at = COA.findIndex((a) => a.code === '1000') + 1;
  banks.forEach((bk, i) => { const a = { code: '101' + i, name: bk.name, type: 'asset', group: 'Current assets', bank: bk.id }; COA.splice(at + i, 0, a); ACC[a.code] = a; });
  if (!ACC['6095']) { const a = { code: '6095', name: 'Bad debts written off', type: 'expense', group: 'Operating expenses' }; COA.splice(COA.findIndex((x) => x.code === '6090') + 1, 0, a); ACC['6095'] = a; }
}
export const bankCode = (db, id) => { const i = (db.bankAccounts || []).findIndex((b) => b.id === id); return '101' + Math.max(0, i); };
export const moneyAcc = (db, method, bankId) => (method === 'Cash' ? '1000' : bankCode(db, bankId || db.bankAccounts?.[0]?.id));
export const isCashAcc = (code) => code === '1000' || /^101\d$/.test(code);

export function buildJournal(db) {
  syncChart(db);
  const start = db.books.start; const J = [];
  const post = (date, ref, type, desc, lines, extra) => { const l = lines.filter((x) => Math.abs(x[1]) > 0.004).map(([acc, amt]) => ({ acc, dr: amt > 0 ? round2(amt) : 0, cr: amt < 0 ? round2(-amt) : 0 })); if (l.length) J.push({ date, ref, type, desc, lines: l, ...extra }); };
  const cost = (pid) => find(db.products, pid)?.cost || 0;
  const cname = (id) => find(db.customers, id)?.name; const sname = (id) => find(db.suppliers, id)?.name;

  // ---- Opening balances: cash, each bank, stock, customer dues, supplier dues ----
  const invOpen = round2(sum(db.products, (p) => (p.stock - sum(db.movements.filter((m) => m.productId === p.id && m.date >= start), (m) => m.qty)) * p.cost));
  const custOpen = round2(sum(db.invoices.filter((i) => i.isOpening), (i) => i.total));
  const supOpen = round2(sum(db.pos.filter((p) => p.isOpening), (p) => p.openingAmount));
  const ob = [['1000', db.books.openingCash || 0], ...(db.bankAccounts || []).map((bk) => [bankCode(db, bk.id), bk.opening || 0]), ['1200', invOpen], ['1100', custOpen], ['2000', -supOpen]];
  ob.push(['3000', -round2(sum(ob, (x) => x[1]))]);
  post(start, 'OPENING', 'Opening', 'Opening balances at books start', ob);

  // ---- Sales bills, discounts and write-offs ----
  for (const inv of db.invoices) {
    if (inv.state !== 'final') continue;
    if (!inv.isOpening && inv.date >= start) {
      const by = {}; for (const l of inv.lines) { const a = LINE_ACC[l.kind] || '4050'; by[a] = (by[a] || 0) + l.amount; }
      const lines = [['1100', inv.total], ['2100', -inv.tax], ['4090', inv.discount]];
      for (const [a, v] of Object.entries(by)) lines.push([a, -v]);
      const diff = round2(sum(lines, (x) => x[1])); if (diff) lines.push(['4000', -diff]);
      post(inv.date, inv.number, 'Sales bill', `${cname(inv.customerId)}${inv.taxType === 'IGST' ? ' · IGST' : ''}`, lines, { party: inv.customerId });
    }
    for (const c of inv.credits || []) {
      if (c.kind === 'writeoff') { post(c.date, c.id, 'Write-off', `${inv.number} · ${c.reason}`, [['6095', c.amount], ['1100', -c.amount]], { party: inv.customerId }); continue; }
      const net = round2(c.amount / (1 + (inv.taxRate || 0) / 100));
      post(c.date, c.id, c.kind === 'discount' ? 'Settlement discount' : 'Credit note', `${inv.number} · ${c.reason}`, [['4095', net], ['2100', round2(c.amount - net)], ['1100', -c.amount]], { party: inv.customerId });
    }
  }
  // ---- Customer receipts (verified / cleared only) & refunds ----
  for (const p of db.payments) {
    if (!['Verified', 'Refunded'].includes(p.status)) continue;
    const d = p.clearedOn || p.date; if (d < start) continue;
    const acc = moneyAcc(db, p.method, p.bankId); const alloc = round2(sum(p.allocations, (a) => a.amount)); const adv = round2(p.amount - alloc);
    post(d, p.id, 'Receipt', `${cname(p.customerId)} · ${p.method}${p.chequeNo ? ' ' + p.chequeNo : ''}`, [[acc, p.amount], ['1100', -alloc], ['2200', -adv]], { party: p.customerId });
    if (p.status === 'Refunded') post(p.refundedOn || d, p.id + '-R', 'Refund', `Refund to ${cname(p.customerId)}`, [['1100', alloc], ['2200', adv], [acc, -p.amount]], { party: p.customerId });
  }
  // ---- Purchases on credit / cash and supplier payments ----
  for (const po of db.pos) {
    if (po.status !== 'Received' || !po.received) continue;
    if (!po.isOpening && po.received >= start) {
      const goods = sum(po.items, (i) => i.qty * i.cost); const gst = round2(goods * (po.gst === false ? 0 : 0.18));
      post(po.received, po.id, 'Purchase', `${sname(po.supplierId)} · ${po.payMode === 'Credit' ? 'credit' : 'cash'} purchase${po.billNo ? ' · bill ' + po.billNo : ''}`, [['1200', goods], ['1300', gst], ['2000', -(goods + gst)]], { supplier: po.supplierId });
    }
    (po.payments || []).forEach((pm, k) => { if (pm.date >= start) post(pm.date, `${po.id}-P${k + 1}`, 'Supplier payment', `${sname(po.supplierId)} · ${pm.method || 'Bank'}`, [['2000', pm.amount], [moneyAcc(db, pm.method, pm.bankId), -pm.amount]], { supplier: po.supplierId }); });
  }
  // ---- Salary advances and payroll ----
  for (const a of db.advances || []) if (a.date >= start) post(a.date, a.id, 'Salary advance', `Advance to ${find(db.employees, a.employeeId)?.name}`, [['1400', a.amount], [moneyAcc(db, a.method, a.bankId), -a.amount]]);
  for (const pr of db.payroll || []) {
    if (pr.status !== 'Paid' || !pr.paidOn || pr.paidOn < start) continue;
    const earned = round2(sum(pr.lines, (l) => l.salary - l.lop + (l.bonus || 0))); const adv = round2(sum(pr.lines, (l) => l.advance || 0)); const other = round2(sum(pr.lines, (l) => l.other || 0)); const net = round2(sum(pr.lines, (l) => l.net));
    post(pr.paidOn, pr.id, 'Payroll', `Salaries for ${pr.month} (${pr.lines.length} staff)`, [['6000', earned], ['1400', -adv], ['6090', -other], [moneyAcc(db, pr.method, pr.bankId), -net]]);
  }
  // ---- Expenses ----
  for (const e of db.expenses) {
    if (e.status !== 'Approved' || e.date < start) continue;
    const pay = e.paidBy === 'Cash' ? '1000' : e.paidBy && e.paidBy !== 'Bank' ? bankCode(db, e.paidBy) : e.paidBy === 'Bank' ? bankCode(db, e.bankId) : CASH_CATS.includes(e.category) ? '1000' : bankCode(db, e.bankId);
    if (e.category === 'Bottle Purchases' || e.category === 'Device Purchases') post(e.date, e.id, 'Cash purchase', e.title, [['1200', e.amount], [pay, -e.amount]]);
    else post(e.date, e.id, 'Expense', e.title, [[EXP_ACC[e.category] || '6090', e.amount], [pay, -e.amount]]);
  }
  // ---- Cash deposits, withdrawals and bank transfers ----
  for (const t of db.transfers || []) if (t.date >= start) { const from = t.from === 'CASH' ? '1000' : bankCode(db, t.from); const to = t.to === 'CASH' ? '1000' : bankCode(db, t.to); post(t.date, t.id, t.from === 'CASH' ? 'Cash deposit' : t.to === 'CASH' ? 'Cash withdrawal' : 'Bank transfer', t.note || `${ACC[from].name} → ${ACC[to].name}`, [[to, t.amount], [from, -t.amount]]); }
  // ---- Stock movements valued at cost (purchase receipts are posted from the purchase) ----
  for (const m of db.movements) {
    if (m.date < start || !m.qty || m.type === 'Purchase receipt') continue;
    const v = round2(m.qty * cost(m.productId)); const t = m.type;
    if (t === 'Machine sold' || t === 'Machine given free') post(m.date, m.id, 'Stock issue', `${t} · ${m.jobId || ''}`, [[t === 'Machine sold' ? '5020' : '5030', -v], ['1200', v]]);
    else if (t === 'Battery (free)') post(m.date, m.id, 'Stock issue', `Free battery · ${m.jobId || ''}`, [['5010', -v], ['1200', v]]);
    else if (/replacement|Allocation/i.test(t)) post(m.date, m.id, 'Stock issue', `${find(db.products, m.productId)?.name} · ${m.jobId || ''}`, [['5000', -v], ['1200', v]]);
    else if (t === 'Customer return') post(m.date, m.id, 'Stock return', m.notes, [['1200', v], ['5000', -v]]);
    else if (v < 0) post(m.date, m.id, 'Stock write-off', `${t} · ${m.notes}`, [['6080', -v], ['1200', v]]);
    else post(m.date, m.id, 'Stock adjustment', `${t} · ${m.notes}`, [['1200', v], ['4100', -v]]);
  }
  // ---- GST for each month is paid on the 20th of the next month (GSTR-3B) ----
  for (let m = start; monthEnd(m) < TODAY; m = addMonths(m, 1)) {
    const me = monthEnd(m); const due = addDays(addMonths(monthStart(m), 1), 19);
    if (due <= TODAY) {
      const out = sum(J.filter((j) => j.date >= m && j.date <= me && j.type !== 'GST payment').flatMap((j) => j.lines.filter((l) => l.acc === '2100')), (l) => l.cr - l.dr);
      const inp = sum(J.filter((j) => j.date >= m && j.date <= me && j.type !== 'GST payment').flatMap((j) => j.lines.filter((l) => l.acc === '1300')), (l) => l.dr - l.cr);
      post(due, 'GST-' + monthKey(m), 'GST payment', `GSTR-3B for ${monthKey(m)}`, [['2100', out], ['1300', -inp], [bankCode(db, db.bankAccounts?.[0]?.id), -round2(out - inp)]]);
    }
  }
  return J.sort((a, b) => a.date.localeCompare(b.date));
}

// Balance of each account (debit positive) for entries in [from, to]
export function balances(J, from = '0000', to = '9999') {
  const b = {}; for (const a of COA) b[a.code] = 0;
  for (const j of J) if (j.date >= from && j.date <= to) for (const l of j.lines) b[l.acc] = round2((b[l.acc] || 0) + l.dr - l.cr);
  return b;
}
export function profitAndLoss(J, from, to) {
  const b = balances(J, from, to); const inc = (c) => -b[c]; const exp = (c) => b[c];
  const revenue = ['4000', '4060', '4010', '4040', '4020', '4030', '4050'].map((c) => [c, inc(c)]);
  const gross = sum(revenue, (r) => r[1]); const less = [['4090', inc('4090')], ['4095', inc('4095')]];
  const net = round2(gross + sum(less, (r) => r[1]));
  const cogsLines = ['5000', '5010', '5020', '5030'].map((c) => [c, exp(c)]); const cogs = round2(sum(cogsLines, (r) => r[1])); const gp = round2(net - cogs);
  const opex = ['6000', '6010', '6020', '6030', '6040', '6050', '6060', '6070', '6080', '6090', '6095'].map((c) => [c, exp(c)]);
  const other = inc('4100'); const ebitda = round2(gp - sum(opex, (r) => r[1]) + other); const dep = exp('6500');
  return { revenue, gross, less, net, cogs, cogsLines, gp, opex, opexTotal: round2(sum(opex, (r) => r[1])), other, ebitda, dep, profit: round2(ebitda - dep) };
}
