import { find } from '@/lib/domain/engine';
export const custName = (db, id) => find(db.customers, id)?.name || '—';
export const empName = (db, id) => find(db.employees, id)?.name || 'Unassigned';
export const locOf = (db, cid, lid) => find(db.customers, cid)?.locations.find((l) => l.id === lid);
export const locName = (db, cid, lid) => locOf(db, cid, lid)?.name || '—';
export const prodName = (db, id) => find(db.products, id)?.name || '—';
export const planName = (db, id) => find(db.plans, id)?.name || '—';
// Staff who can do site visits: field technicians first, then managers and the owner.
export const techs = (db) => { const a = db.employees.filter((e) => e.status === 'Active'); const r = ['Field Technician', 'Manager', 'Owner / Super Admin']; return r.flatMap((x) => a.filter((e) => e.role === x)); };
export const sales = (db) => db.employees.filter((e) => e.role === 'Sales Employee' || e.role === 'Manager' || e.role === 'Owner / Super Admin');
export const empOpts = (list) => list.map((e) => ({ value: e.id, label: e.name }));
export const custOpts = (db) => db.customers.map((c) => ({ value: c.id, label: `${c.name} (${c.id})` }));
export function techForAddress(addr = '', db) {
  const a = addr.toLowerCase(); const m = [[/kakkanad|aluva|edappally|kalamassery|infopark|smart ?city/, 'E007'], [/trivandrum|thiruvananthapuram|kowdiar|pattom|technopark|kollam|vattiyoorkavu|vazhuthacaud/, 'E008'], [/thrissur|kottayam|munnar|alappuzha|alleppey|pala/, 'E009'], [/kozhikode|calicut|malabar|kannur/, 'E010']];
  let r = 'E006'; for (const [re, id] of m) if (re.test(a)) { r = id; break; }
  return !db || db.employees.some((e) => e.id === r && e.status === 'Active') ? r : techs(db)[0]?.id || '';
}
export const CUSTOMER_TYPES = ['Individual', 'Residential', 'Business', 'Corporate', 'Hotel', 'Hospital / Clinic', 'Restaurant', 'Retail', 'Other'];
export const SOURCES = ['Website', 'Referral', 'Instagram', 'Google search', 'Walk-in', 'Direct sales', 'LinkedIn', 'Trade show', 'Tender'];
export const OWNERSHIP = ['Company-owned (free placement)', 'Company-owned (paid rental)', 'Customer-owned', 'Deposit-based placement', 'Ownership not yet specified'];
export const PAY_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Razorpay'];
export const EXPENSE_CATS = ['Office Rent', 'Travel', 'Fuel', 'Employee Expenses', 'Device Purchases', 'Bottle Purchases', 'Maintenance', 'Marketing', 'Utilities', 'Other'];
export const STAGES = ['New', 'Contacted', 'Site Visit Required', 'Site Visit Completed', 'Quotation Sent', 'Negotiation', 'Converted', 'Lost'];
export const SUB_STATUSES = ['Pending Installation', 'Active', 'Paused', 'Suspended', 'Expired', 'Cancelled'];
export const JOB_TYPES = ['Renewal', 'Installation', 'Maintenance', 'Device Recovery'];
export const JOB_STATUSES = ['Scheduled', 'Assigned', 'Accepted', 'In Progress', 'Completed', 'Rescheduled', 'Failed Visit', 'Cancelled'];
export const DEVICE_STATUSES = ['Available', 'Reserved', 'Installed', 'Under Maintenance', 'Damaged', 'Returned', 'Retired'];
export const ROLES = ['Owner / Super Admin', 'Manager', 'Accountant', 'Sales Employee', 'Field Technician'];

export const moneyOpts = (db) => [{ value: 'Cash', label: 'Cash in hand' }, ...(db.bankAccounts || []).map((b) => ({ value: b.id, label: b.name }))];
export const fromMoney = (v) => (v === 'Cash' || !v ? { method: 'Cash' } : { method: 'Bank', bankId: v });
export const moneyLabel = (db, m, bid) => (m === 'Cash' ? 'Cash' : (db.bankAccounts || []).find((b) => b.id === bid)?.name || 'Bank');
export const BASE_ITEM_TYPES = ['Machine', 'Refill', 'Battery'];
export const itemTypes = (db) => [...new Set([...BASE_ITEM_TYPES, ...(db?.settings?.inventory?.itemTypes || []), ...(db?.products || []).map((p) => p.type).filter(Boolean)])];
export const firstOf = (db, type) => db.products.find((p) => (p.type || 'Refill') === type && p.status !== 'Inactive')?.id || '';
