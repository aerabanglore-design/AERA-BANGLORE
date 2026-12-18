import { describe, it, expect } from 'vitest';
import { buildSeed, buildFresh } from '@/lib/domain/seed';
import { buildJournal, balances } from '@/lib/domain/accounts';
import { gstType } from '@/lib/domain/engine';

const tb = (db) => { const J = buildJournal(db); const b = balances(J, '0000', '2099-12-31'); return Math.round(Object.values(b).reduce((a, v) => a + v, 0) * 100) / 100; };

describe('books', () => {
  it('sample company file: every journal entry balances', () => {
    const J = buildJournal(buildSeed());
    for (const j of J) { const d = j.lines.reduce((a, l) => a + l.dr - l.cr, 0); expect(Math.abs(d)).toBeLessThan(0.01); }
    expect(Math.abs(tb(buildSeed()))).toBeLessThan(0.01);
  });
  it('fresh company file: empty books still balance', () => {
    expect(Math.abs(tb(buildFresh('2026-12-08')))).toBeLessThan(0.01);
  });
  it('GST: Karnataka customer → CGST+SGST, other state → IGST', () => {
    const db = buildSeed();
    expect(gstType(db, { stateCode: '29' })).toBe('CGST+SGST');
    expect(gstType(db, { gstin: '33AACCW9910E1Z2' })).toBe('IGST');
  });
});
