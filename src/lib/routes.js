// Single source of truth for screens, their URLs and the sidebar.
// `key` is the internal screen id used by go()/open(); `slug` is the public URL path.

/** Sidebar: [group, [[key, label, icon], ...]] */
export const NAV = [
  ['Daily work', [['dashboard', 'Dashboard', 'dashboard'], ['renewals', 'Renewals', 'refresh'], ['installations', 'Installations', 'tool']]],
  ['Customers', [['customers', 'Customers', 'users'], ['subscriptions', 'Sites', 'pin']]],
  ['Money', [['invoices', 'Bills', 'receipt'], ['payments', 'Payments Received', 'card'], ['outstanding', 'Customer Dues', 'alert'], ['ledger', 'Customer Statement', 'book'], ['expenses', 'Expenses', 'wallet'], ['cash-bank', 'Cash & Bank', 'card'], ['daybook', 'Day Book & Registers', 'list']]],
  ['Purchases & Stock', [['purchase-orders', 'Purchases', 'cart'], ['supplier-dues', 'Supplier Dues', 'alert'], ['suppliers', 'Suppliers', 'truck'], ['bottle-inventory', 'Stock', 'package']]],
  ['Staff', [['employees', 'Employees', 'user'], ['attendance', 'Attendance', 'clock'], ['payroll', 'Payroll', 'wallet']]],
  ['Accounts', [['profit-loss', 'Profit & Loss', 'trend'], ['balance-sheet', 'Balance Sheet', 'layers'], ['cash-flow', 'Cash Flow', 'wallet'], ['gst', 'GST', 'receipt']]],
  ['Settings', [['settings', 'Settings', 'settings']]],
];

/** Screens reachable by URL but not in the sidebar (linked from inside other screens). */
const EXTRA = [['journal', 'Journal'], ['reports', 'Reports'], ['audit-logs', 'Audit log'], ['stock-movements', 'Stock movements'], ['catalogue', 'Items'],
  ['service-calendar', 'Service calendar'], ['service-history', 'Service history'], ['service-assignments', 'Assignments'], ['devices', 'Devices'], ['maintenance', 'Maintenance'],
  ['billing-runs', 'Billing runs'], ['recurring-billing', 'Recurring billing'], ['billing-dashboard', 'Billing overview'], ['plans', 'Plans'], ['expired', 'Ended sites'],
  ['enquiries', 'Enquiries'], ['quotations', 'Quotations'], ['follow-ups', 'Follow-ups'], ['tasks', 'Tasks'], ['performance', 'Performance'], ['analytics', 'Analytics'], ['roles', 'Roles']];

/** Friendlier URLs for a few internal keys. */
const SLUG = { invoices: 'bills', subscriptions: 'sites', 'bottle-inventory': 'stock', 'purchase-orders': 'purchases', outstanding: 'customer-dues', ledger: 'customer-statement', payments: 'payments-received' };

export const SCREENS = [...NAV.flatMap(([, items]) => items.map(([key, title]) => ({ key, title }))), ...EXTRA.map(([key, title]) => ({ key, title }))]
  .map((s) => ({ ...s, slug: SLUG[s.key] || s.key }));
const BY_SLUG = Object.fromEntries(SCREENS.map((s) => [s.slug, s]));
const BY_KEY = Object.fromEntries(SCREENS.map((s) => [s.key, s]));

export const screenBySlug = (slug) => BY_SLUG[slug];
export const screenByKey = (key) => BY_KEY[key];

/** URL for a screen key plus optional params (encoded as query string). */
export function hrefFor(key, params = {}) {
  const slug = BY_KEY[key]?.slug || key;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return '/' + slug + (s ? '?' + s : '');
}

/** Query string → params object understood by screens ('true'/'false' become booleans). */
export function paramsFrom(searchParams) {
  const o = {};
  for (const [k, v] of searchParams.entries()) o[k] = v === 'true' ? true : v === 'false' ? false : v;
  return o;
}

/** Paths that don't need a signed-in user. */
export const PUBLIC_PATHS = ['/login', '/auth/callback', '/reset-password', '/offline'];
