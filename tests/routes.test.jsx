import { describe, it, expect } from 'vitest';
import fs from 'fs'; import path from 'path';
import { SCREENS, hrefFor, screenBySlug, paramsFrom } from '@/lib/routes';
import { PAGES, OVERLAYS } from '@/components/shell/registry';

const src = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => /\.jsx?$/.test(f)).map((f) => fs.readFileSync(path.join(d, f), 'utf8')).join('\n');
const code = src(path.resolve(import.meta.dirname, '../src'));

describe('routes', () => {
  it('every screen has a component', () => { for (const s of SCREENS) expect(PAGES[s.key], s.key).toBeTypeOf('function'); });
  it('every go(...) target in the code is a routed screen', () => {
    const targets = new Set([...code.matchAll(/\bgo\('([a-z-]+)'/g)].map((m) => m[1]));
    const keys = new Set(SCREENS.map((s) => s.key));
    expect([...targets].filter((t) => !keys.has(t))).toEqual([]);
  });
  it('every open(...) drawer kind exists', () => {
    const kinds = new Set([...code.matchAll(/\bopen\('([a-z]+)'/g)].map((m) => m[1]));
    const missing = [...kinds].filter((k) => !OVERLAYS[k] && !['page'].includes(k) && !/-new|-edit/.test(k));
    expect(missing).toEqual([]);
  });
  it('builds and parses URLs', () => {
    expect(hrefFor('invoices', { new: true, customerId: 'C001' })).toBe('/bills?new=true&customerId=C001');
    expect(screenBySlug('bills').key).toBe('invoices');
    expect(paramsFrom(new URLSearchParams('new=true&x=1'))).toEqual({ new: true, x: '1' });
  });
});
