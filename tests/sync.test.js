import { describe, it, expect } from 'vitest';
import { toRows, fromRows, createSync, stable } from '@/lib/sync/sync';
import { buildSeed } from '@/lib/domain/seed';

const rt = (v) => JSON.parse(stable(v)); // simulate Postgres jsonb (re-ordered keys)
function memoryServer() {
  const rows = new Map(); const hist = []; let clock = 0;
  const ts = () => new Date(Date.UTC(2026, 0, 1) + ++clock * 1000).toISOString(); const K = (r) => r.collection + '|' + r.id;
  return {
    rows,
    adapter: () => ({
      async fetchAll() { return [...rows.values()].map((r) => ({ ...r, data: rt(r.data) })); },
      async upsert(rs) { let t; for (const r of rs) { t = ts(); rows.set(K(r), { ...r, data: rt(r.data), updated_at: t }); } return t; },
      async remove(ks) { for (const k of ks) { rows.delete(K(k)); hist.push({ ...k, changed_at: ts() }); } },
      async changesSince(s) { const r = [...rows.values()].filter((x) => x.updated_at >= s).map((x) => ({ ...x, data: rt(x.data) })); return { rows: r, deleted: hist.filter((h) => h.changed_at >= s), maxTs: r.reduce((m, x) => (x.updated_at > m ? x.updated_at : m), '') }; },
    }),
  };
}
const settle = () => new Promise((r) => setTimeout(r, 500));

describe('sync engine', () => {
  it('round-trips the whole company file through rows', () => {
    const db = buildSeed(); const rows = [...toRows(db).values()];
    expect(stable(fromRows(rows.map((r) => ({ ...r, data: rt(r.data) }))))).toBe(stable(db));
  });

  it('uploads, merges edits from two admins and keeps order', async () => {
    const srv = memoryServer(); const db = buildSeed();
    const A = createSync(srv.adapter()); const B = createSync(srv.adapter());
    expect(await A.loadAll()).toBeNull();
    await A.replaceAll(db);
    const dbB = await B.loadAll(); expect(stable(dbB)).toBe(stable(db));

    const dA = structuredClone(db); dA.customers[0].name = 'Changed'; dA.invoices.unshift({ ...dA.invoices[0], id: 'INV-NEW', number: 'INV-NEW' }); dA.expenses.pop();
    A.schedule(dA); await settle(); expect(A.pending()).toBe(false);

    const dB = structuredClone(dbB); dB.payments[0].notes = 'B note'; B.schedule(dB); await settle();
    const merged = await B.pull(dB);
    expect(merged.customers[0].name).toBe('Changed');
    expect(merged.invoices[0].id).toBe('INV-NEW');
    expect(merged.expenses.length).toBe(db.expenses.length - 1);
    expect(merged.payments[0].notes).toBe('B note');

    const reA = await A.pull(dA); expect(reA.payments[0].notes).toBe('B note');
    expect(await A.pull(reA)).toBeNull();
  });

  it('retries after a failed save', async () => {
    const srv = memoryServer(); const ad = srv.adapter(); let fail = true; const statuses = [];
    const flaky = { ...ad, upsert: async (r) => { if (fail) throw new Error('Failed to fetch'); return ad.upsert(r); } };
    const S = createSync(flaky, (s) => statuses.push(s)); await S.loadAll();
    S.schedule({ customers: [{ id: 'C1', name: 'x' }] }); await settle();
    expect(statuses).toContain('error'); expect(S.pending()).toBe(true);
    fail = false; await new Promise((r) => setTimeout(r, 5300));
    expect(statuses.at(-1)).toBe('saved'); expect(srv.rows.has('customers|C1')).toBe(true);
  }, 10000);
});
