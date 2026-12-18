// Turns the in-memory db object into one database row per record and keeps them in sync.
// Arrays of objects with unique string ids  → one row per item (collection = key) + an "_order" row of ids.
// Everything else (settings, books, attendance …) → one "_meta" row per key.
export const META = '_meta', ORDER = '_order';
const SEP = '\u0001';
export const keyOf = (r) => r.collection + SEP + r.id;
const splitKey = (k) => { const i = k.indexOf(SEP); return { collection: k.slice(0, i), id: k.slice(i + 1) }; };
export function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : stable(x))).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
}
const isRecArr = (v) => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && x.id) && new Set(v.map((x) => x.id)).size === v.length;

export function toRows(db) {
  const rows = new Map();
  for (const [k, v] of Object.entries(db)) {
    if (v === undefined) continue;
    if (isRecArr(v)) { for (const x of v) rows.set(k + SEP + x.id, { collection: k, id: x.id, data: x }); rows.set(ORDER + SEP + k, { collection: ORDER, id: k, data: v.map((x) => x.id) }); }
    else rows.set(META + SEP + k, { collection: META, id: k, data: v });
  }
  return rows;
}
export function fromRows(rows) {
  const db = {}; const orders = {}; const recs = {};
  for (const r of rows) {
    if (r.collection === META) db[r.id] = r.data;
    else if (r.collection === ORDER) orders[r.id] = r.data;
    else (recs[r.collection] = recs[r.collection] || new Map()).set(r.id, r.data);
  }
  for (const col of new Set([...Object.keys(orders), ...Object.keys(recs)])) {
    if (db[col] !== undefined) continue; // stored whole as _meta
    const m = recs[col] || new Map(); const ord = orders[col] || []; const seen = new Set(); const arr = [];
    for (const id of ord) if (m.has(id) && !seen.has(id)) { arr.push(m.get(id)); seen.add(id); }
    for (const [id, x] of m) if (!seen.has(id)) arr.push(x); // added elsewhere, not yet in our order list
    db[col] = arr;
  }
  return db;
}

// adapter: { fetchAll(), upsert(rows), remove(keys[]), changesSince(ts) → { rows, deleted:[{collection,id}], maxTs } }
export function createSync(adapter, onStatus = () => {}) {
  let base = new Map(); let lastSeen = null; let latest = null; let timer = null; let running = false; let again = false; let retry = null; let pendingSince = 0;
  const status = (s, e) => { onStatus(s, e); };
  const pending = () => !!timer || running || !!retry;
  const bump = (ts) => { if (ts && (!lastSeen || ts > lastSeen)) lastSeen = ts; };

  async function loadAll() {
    const rows = await adapter.fetchAll();
    base = new Map(rows.map((r) => [keyOf(r), stable(r.data)]));
    for (const r of rows) bump(r.updated_at);
    return rows.length ? fromRows(rows) : null;
  }
  async function replaceAll(db) { latest = db; await flush(true); }
  function schedule(db) { latest = db; if (!pendingSince) pendingSince = Date.now(); status('saving'); clearTimeout(timer); timer = setTimeout(() => { timer = null; flush(); }, 350); }
  async function flush(throwErr) {
    if (!latest) return;
    if (running) { again = true; return; }
    running = true; clearTimeout(retry); retry = null;
    try {
      const rows = toRows(latest); const up = []; const del = [];
      for (const [k, r] of rows) { const j = stable(r.data); if (base.get(k) !== j) up.push([k, r, j]); }
      for (const k of base.keys()) if (!rows.has(k)) del.push(k);
      if (up.length) { const ts = await adapter.upsert(up.map(([, r]) => r)); bump(ts); }
      if (del.length) await adapter.remove(del.map(splitKey));
      for (const [k, , j] of up) base.set(k, j); for (const k of del) base.delete(k);
      if (!again) { pendingSince = 0; status('saved'); }
    } catch (e) {
      status('error', e); if (throwErr) { running = false; throw e; }
      retry = setTimeout(() => { retry = null; flush(); }, 5000);
    } finally { running = false; if (again) { again = false; flush(); } }
  }
  // Fetch other people's changes. Returns a new db, or null when nothing changed (or we have unsaved work).
  async function pull(current) {
    if (pending() || !lastSeen) return null;
    const since = new Date(new Date(lastSeen).getTime() - 5000).toISOString();
    const { rows, deleted, maxTs } = await adapter.changesSince(since);
    if (pending()) return null;
    bump(maxTs);
    const changed = rows.filter((r) => base.get(keyOf(r)) !== stable(r.data));
    const gone = deleted.map(keyOf).filter((k) => base.has(k) && !rows.some((r) => keyOf(r) === k));
    if (!changed.length && !gone.length) return null;
    const all = toRows(current);
    for (const r of changed) { all.set(keyOf(r), r); base.set(keyOf(r), stable(r.data)); }
    for (const k of gone) { all.delete(k); base.delete(k); }
    const db = fromRows(all.values()); latest = db; return db;
  }
  return { loadAll, replaceAll, schedule, flush, pull, pending, unsavedFor: () => (pendingSince ? Date.now() - pendingSince : 0) };
}
