// Date + money helpers. All dates are 'YYYY-MM-DD' strings handled in UTC to avoid TZ drift.
// Demo build: fixed date so the sample data reads correctly. Live build: today's date in India.
const istToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
/** Live mode (Supabase) unless NEXT_PUBLIC_DATA_MODE=demo. Demo keeps a fixed date so the sample data reads correctly. */
export const LIVE = process.env.NEXT_PUBLIC_DATA_MODE !== 'demo';
export const TODAY = LIVE ? istToday() : '2026-12-07';

export const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const fd = (dt) => dt.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return fd(d); };
export const addMonths = (s, n) => {
  const d = pd(s); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); return fd(d);
};
export const diffDays = (a, b) => Math.round((pd(a) - pd(b)) / 86400000);
export const monthKey = (s) => s.slice(0, 7);
export const monthStart = (s) => s.slice(0, 8) + '01';
export const monthEnd = (s) => addDays(addMonths(monthStart(s), 1), -1);
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (k) => `${MN[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`;
export const monthShort = (k) => MN[+k.slice(5, 7) - 1];
export const fmtDate = (s) => { if (!s) return '—'; const d = pd(s); return `${String(d.getUTCDate()).padStart(2, '0')} ${MN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const fmtShort = (s) => { if (!s) return '—'; const d = pd(s); return `${d.getUTCDate()} ${MN[d.getUTCMonth()]}`; };
export const weekday = (s) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][pd(s).getUTCDay()];

export const inr = (n, dec = 0) => {
  const v = Number(n || 0); const neg = v < 0;
  const s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (neg ? '−₹' : '₹') + s;
};
export const inrK = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e7) return '₹' + (v / 1e7).toFixed(2) + ' Cr';
  if (Math.abs(v) >= 1e5) return '₹' + (v / 1e5).toFixed(2) + ' L';
  if (Math.abs(v) >= 1e3) return '₹' + (v / 1e3).toFixed(1) + 'k';
  return '₹' + Math.round(v);
};
export const round2 = (n) => Math.round(n * 100) / 100;
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
export const by = (arr, key) => Object.fromEntries(arr.map((x) => [x[key], x]));
export const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
export const uid = (prefix, list, pad = 3) => {
  let max = 0; for (const x of list) { const n = parseInt(String(x.id).replace(/\D/g, ''), 10); if (n > max) max = n; }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
};
export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
export const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
export const cx = (...a) => a.filter(Boolean).join(' ');
export const nowStamp = () => {
  const d = new Date(); const t = d.toTimeString().slice(0, 5);
  return `${TODAY} ${t}`;
};
