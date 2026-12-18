'use client';
import React, { useState, useEffect, useRef, useMemo, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { cx, inr, inrK, fmtDate } from '@/lib/domain/util';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

// ---------------- Icons (stroke, 24 grid) ----------------
const P = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  repeat: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
  layers: 'M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  calendar: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  droplet: 'M12 2.7l5.7 5.6a8 8 0 1 1-11.3 0z',
  clipboard: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 2h6v4H9zM9 12h6M9 16h4',
  history: 'M3 3v5h5M3.1 13A9 9 0 1 0 6 5.3L3 8M12 7v5l4 2',
  cpu: 'M4 4h16v16H4zM9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3',
  tool: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z',
  undo: 'M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13',
  flask: 'M9 2h6M10 2v6.3L4.5 18.4A2.4 2.4 0 0 0 6.6 22h10.8a2.4 2.4 0 0 0 2.1-3.6L14 8.3V2M7 15h10',
  package: 'M16.5 9.4 7.5 4.2M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7zM3.3 7 12 12l8.7-5M12 22V12',
  shuffle: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
  truck: 'M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  cart: 'M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6',
  pie: 'M21.2 15.9A10 10 0 1 1 8 2.8M22 12A10 10 0 0 0 12 2v10z',
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5',
  card: 'M1 4h22v16H1zM1 10h22',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15zM20 17v5H6.5A2.5 2.5 0 0 1 4 19.5',
  wallet: 'M20 12V8H6a2 2 0 0 1 0-4h12v4M4 6v12a2 2 0 0 0 2 2h14v-4M18 12a2 2 0 0 0 0 4h4v-4z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  check: 'M20 6 9 17l-5-5',
  checksq: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  bar: 'M12 20V10M18 20V4M6 20v-4',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  plus: 'M12 5v14M5 12h14',
  bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6', down: 'M6 9l6 6 6-6',
  x: 'M18 6 6 18M6 6l12 12',
  more: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  menu: 'M3 12h18M3 6h18M3 18h18',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z',
  trash: 'M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4h6v2',
  filter: 'M22 3H2l8 9.5V19l4 2v-8.5z',
  play: 'M5 3l14 9-14 9z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2',
  pin: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  msg: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
  building: 'M3 21h18M5 21V5l7-3v19M19 21V9l-7-3M9 9h.01M9 13h.01M9 17h.01M15 13h.01M15 17h.01',
  copy: 'M9 9h13v13H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  sidebar: 'M3 3h18v18H3zM9 3v18',
  dot: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
};
export function Icon({ n, s = 16, className, style }) {
  return <svg className={cx('ic', className)} style={style} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n] || P.dot} /></svg>;
}
export function BrandMark({ size = 30, className, style }) {
  return <span className={cx('logo-mark', className)} style={{ width: size, height: size, ...style }} aria-hidden="true">
    <svg viewBox="0 0 100 100" width={Math.max(16, size - 6)} height={Math.max(16, size - 6)}>
      <path fill="#739eb0" d="M58 14C81 14 89 40 78 76H62C71 46 67 26 52 22Z" />
      <path fill="#2e8382" d="M22 84L49 20C71 20 79 44 66 84H52C60 60 57 46 49 46C43 46 39 58 34 84Z" />
    </svg>
  </span>;
}

// ---------------- Status badges ----------------
const TONE = {
  green: ['Active', 'Paid', 'Completed', 'Verified', 'Approved', 'Converted', 'Installed', 'Present', 'Received', 'Done', 'Available', 'Delivered (simulated)', 'Read (simulated)', 'In stock', 'Completed '],
  amber: ['Pending', 'Partially Paid', 'Pending Verification', 'Paused', 'Negotiation', 'Quotation Sent', 'Rescheduled', 'Reserved', 'Half day', 'In progress', 'In Progress', 'Under Maintenance', 'Low', 'Pending Approval', 'Due soon', 'Completed with errors', 'Queued (simulated)', 'Sent', 'Medium'],
  red: ['Bounced', 'Written Off', 'Overdue', 'Failed Visit', 'Cancelled', 'Rejected', 'Lost', 'Damaged', 'Suspended', 'Leave', 'Out of stock', 'High', 'Urgent', 'Refunded', 'Failed', 'Declined'],
  blue: ['Unpaid', 'Assigned', 'Accepted', 'Contacted', 'Site Visit Required', 'Site Visit Completed', 'Scheduled', 'To do', 'New', 'Consolidated', 'Running'],
  grey: ['Draft', 'Expired', 'Returned', 'Retired', 'Weekly off', 'Normal', 'Separate', 'Inactive', 'Absent'],
};
const toneOf = (s) => { for (const [t, l] of Object.entries(TONE)) if (l.includes(s)) return t; return 'grey'; };
export const Badge = ({ s, tone, children }) => <span className={cx('badge', 'b-' + (tone || toneOf(s)))}>{children || s}</span>;

// ---------------- Basic controls ----------------
export const Btn = ({ v = 'default', icon, children, sm, className, ...p }) => (
  <button type="button" className={cx('btn', 'btn-' + v, sm && 'btn-sm', !children && 'btn-icon', className)} {...p}>{icon && <Icon n={icon} s={sm ? 14 : 16} />}{children && <span>{children}</span>}</button>
);
export const Field = ({ label, req, hint, error, children, span }) => (
  <label className={cx('field', span && 'span-' + span)}><span className="flabel">{label}{req && <b className="req">*</b>}</span>{children}{error ? <span className="ferr">{error}</span> : hint ? <span className="fhint">{hint}</span> : null}</label>
);
export const Input = (p) => <input className="inp" {...p} value={p.value ?? ''} />;
export const Num = ({ value, onChange, ...p }) => <input className="inp" type="number" inputMode="decimal" {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
export const DateIn = (p) => <input className="inp" type="date" {...p} value={p.value ?? ''} />;
export const Select = ({ options, placeholder, ...p }) => (
  <select className="inp" {...p} value={p.value ?? ''}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);
export const Textarea = (p) => <textarea className="inp" rows={3} {...p} value={p.value ?? ''} />;
export const Toggle = ({ checked, onChange, label }) => (
  <label className="toggle"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} /><span className="track"><span /></span>{label && <span>{label}</span>}</label>
);
export const Check = ({ checked, onChange, label }) => <label className="check"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;

export function Tabs({ tabs, value, onChange, small }) {
  return <div className={cx('tabs', small && 'tabs-sm')} role="tablist">{tabs.map((t) => { const k = typeof t === 'string' ? t : t.key; const l = typeof t === 'string' ? t : t.label; return <button key={k} role="tab" aria-selected={value === k} className={cx('tab', value === k && 'on')} onClick={() => onChange(k)}>{l}{t.count !== undefined && <span className="tcount">{t.count}</span>}</button>; })}</div>;
}
export function Seg({ options, value, onChange }) {
  return <div className="seg">{options.map((o) => { const k = typeof o === 'string' ? o : o.value; const l = typeof o === 'string' ? o : o.label; return <button key={k} className={cx(value === k && 'on')} onClick={() => onChange(k)}>{l}</button>; })}</div>;
}

export const Card = ({ title, actions, children, className, pad = true, sub }) => (
  <section className={cx('card', className)}>
    {(title || actions) && <header className="card-h"><div><h3>{title}</h3>{sub && <p className="muted sm">{sub}</p>}</div><div className="card-a">{actions}</div></header>}
    <div className={pad ? 'card-b' : ''}>{children}</div>
  </section>
);
export function Kpi({ label, value, sub, tone, icon, onClick }) {
  return <button type="button" className={cx('kpi', tone && 'kpi-' + tone, onClick && 'clickable')} onClick={onClick} disabled={!onClick}>
    <span className="kpi-l">{icon && <Icon n={icon} s={14} />}{label}</span><span className="kpi-v">{value}</span>{sub && <span className="kpi-s">{sub}</span>}
  </button>;
}
export const PageHead = ({ title, sub, children }) => (
  <div className="phead"><div className="phead-t"><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="phead-a">{children}</div></div>
);
export const Empty = ({ icon = 'inbox', title = 'Nothing here yet', sub, action }) => (
  <div className="empty"><Icon n={icon} s={28} /><b>{title}</b>{sub && <span>{sub}</span>}{action}</div>
);
export const KV = ({ items }) => <dl className="kv">{items.filter(Boolean).map(([k, v], i) => <React.Fragment key={i}><dt>{k}</dt><dd>{v ?? '—'}</dd></React.Fragment>)}</dl>;

// ---------------- Overlays ----------------
export function Modal({ open, title, onClose, children, footer, size = 'md', sub, className }) {
  useEffect(() => { if (!open) return; const h = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);
  if (!open) return null;
  return <div className={cx('ov', className)} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
    <div className={cx('modal', 'm-' + size)} role="dialog" aria-modal="true" aria-label={title}>
      <header className="m-h"><div><h2>{title}</h2>{sub && <p className="muted sm">{sub}</p>}</div><Btn v="ghost" icon="x" onClick={onClose} aria-label="Close" /></header>
      <div className="m-b">{children}</div>
      {footer && <footer className="m-f">{footer}</footer>}
    </div>
  </div>;
}

/** Printable document preview modal (Print / Save as PDF via browser print dialog). */
export function PdfModal({ open, title, sub, size = 'lg', onClose, children }) {
  const prevTitleRef = useRef(null);
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const next = String(title || 'Document').replace(/\.pdf$/i, '');
    const before = () => { if (prevTitleRef.current === null) prevTitleRef.current = document.title; document.title = next; };
    const after = () => { if (prevTitleRef.current !== null) { document.title = prevTitleRef.current; prevTitleRef.current = null; } };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); after(); };
  }, [open, title]);

  if (!open) return null;
  const print = () => {
    if (prevTitleRef.current === null) prevTitleRef.current = document.title;
    document.title = String(title || 'Document').replace(/\.pdf$/i, '');
    window.print();
  };
  const node = <Modal open={open} size={size} title={title} sub={sub || 'Print or save as PDF using your browser print dialog.'} onClose={onClose} className="ov-print"
    footer={<><span className="muted sm grow">Choose “Save as PDF” in the print dialog to save a PDF file.</span><Btn onClick={onClose}>Close</Btn><Btn v="primary" icon="printer" onClick={print}>Print / Save PDF</Btn></>}>
    <div className="paper">{children}</div>
  </Modal>;
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}
export function Drawer({ open, title, sub, onClose, children, footer, wide, badge }) {
  useEffect(() => { if (!open) return; const h = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);
  if (!open) return null;
  return <div className="ov ov-d" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
    <aside className={cx('drawer', wide && 'drawer-w')} role="dialog" aria-modal="true" aria-label={title}>
      <header className="d-h"><div className="d-ht"><h2>{title} {badge}</h2>{sub && <p className="muted sm">{sub}</p>}</div><Btn v="ghost" icon="x" onClick={onClose} aria-label="Close" /></header>
      <div className="d-b">{children}</div>
      {footer && <footer className="d-f">{footer}</footer>}
    </aside>
  </div>;
}
export function Menu({ items, label = 'More actions', icon = 'more', btn }) {
  const [o, setO] = useState(false); const ref = useRef();
  useEffect(() => { if (!o) return; const h = (e) => !ref.current?.contains(e.target) && setO(false); const k = (e) => e.key === 'Escape' && setO(false); document.addEventListener('pointerdown', h); window.addEventListener('keydown', k); return () => { document.removeEventListener('pointerdown', h); window.removeEventListener('keydown', k); }; }, [o]);
  return <div className="menu" ref={ref}>
    {btn ? <span onClick={() => setO(!o)}>{btn}</span> : <Btn v="ghost" sm icon={icon} aria-label={label} onClick={(e) => { e.stopPropagation(); setO(!o); }} />}
    {o && <div className="menu-bg" onClick={(e) => { e.stopPropagation(); setO(false); }} />}
    {o && <div className="menu-p" role="menu" onClick={(e) => e.stopPropagation()}>{items.filter(Boolean).map((it, i) => it === '-' ? <hr key={i} /> : <button key={i} role="menuitem" disabled={it.disabled} className={cx(it.danger && 'danger')} onClick={() => { setO(false); it.onClick(); }}>{it.icon && <Icon n={it.icon} s={14} />}{it.label}</button>)}</div>}
  </div>;
}

// ---------------- Data table ----------------
export function DataTable({ rows, columns, searchKeys, filters = [], onRow, pageSize = 12, empty, toolbar, initialSort, rowKey = 'id', dense, select, onSelect, selected, hideSearch, placeholder = 'Search…' }) {
  const [q, setQ] = useState(''); const [f, setF] = useState({}); const [sort, setSort] = useState(initialSort || null); const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [q, f, rows.length]);
  const filtered = useMemo(() => {
    let r = rows;
    if (q && searchKeys) { const qq = q.toLowerCase(); r = r.filter((x) => searchKeys.some((k) => String(typeof k === 'function' ? k(x) : x[k] ?? '').toLowerCase().includes(qq))); }
    for (const fl of filters) { const v = f[fl.key]; if (v) r = r.filter((x) => String(fl.get ? fl.get(x) : x[fl.key]) === v); }
    if (sort) { const col = columns.find((c) => c.key === sort.key); const get = col?.sort || ((x) => x[sort.key]); r = [...r].sort((a, b) => { const A = get(a), B = get(b); const c = typeof A === 'number' && typeof B === 'number' ? A - B : String(A ?? '').localeCompare(String(B ?? ''), 'en', { numeric: true }); return sort.dir === 'asc' ? c : -c; }); }
    return r;
  }, [rows, q, f, sort, searchKeys, filters, columns]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)); const pg = Math.min(page, pages - 1);
  const shown = filtered.slice(pg * pageSize, pg * pageSize + pageSize);
  const toggleSort = (c) => { if (c.nosort) return; setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.num ? 'desc' : 'asc' })); };
  const allSel = select && shown.length && shown.every((r) => selected?.includes(r[rowKey]));
  return <div className="dt">
    {(!hideSearch || filters.length || toolbar) && <div className="dt-bar">
      {!hideSearch && <div className="search"><Icon n="search" s={15} /><input aria-label="Search table" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="clr" onClick={() => setQ('')} aria-label="Clear"><Icon n="x" s={13} /></button>}</div>}
      {filters.map((fl) => <select key={fl.key} className="inp inp-sm" aria-label={fl.label} value={f[fl.key] || ''} onChange={(e) => setF({ ...f, [fl.key]: e.target.value })}><option value="">{fl.label}: All</option>{fl.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>)}
      <div className="dt-tools">{toolbar}</div>
    </div>}
    <div className="scroll"><table className={cx('tbl', 'tbl-cards', dense && 'tbl-d')}>
      <thead><tr>
        {select && <th className="w-sel"><input type="checkbox" aria-label="Select all" checked={!!allSel} onChange={(e) => onSelect(e.target.checked ? [...new Set([...(selected || []), ...shown.map((r) => r[rowKey])])] : (selected || []).filter((id) => !shown.some((r) => r[rowKey] === id)))} /></th>}
        {columns.map((c) => <th key={c.key} className={cx(c.num && 'num', !c.nosort && 'sortable', c.hideSm && 'hide-sm')} style={{ width: c.w }} onClick={() => toggleSort(c)}>{c.label}{sort?.key === c.key && <span className="sarr">{sort.dir === 'asc' ? '↑' : '↓'}</span>}</th>)}
      </tr></thead>
      <tbody>
        {shown.map((r) => <tr key={r[rowKey]} className={cx(onRow && 'clickable')} onClick={() => onRow?.(r)}>
          {select && <td className="w-sel" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label="Select row" checked={!!selected?.includes(r[rowKey])} onChange={(e) => onSelect(e.target.checked ? [...(selected || []), r[rowKey]] : selected.filter((x) => x !== r[rowKey]))} /></td>}
          {columns.map((c, ci) => <td key={c.key} data-label={typeof c.label === 'string' ? c.label : ''} className={cx(c.num && 'num', c.hideSm && 'hide-sm', ci === 0 && 'c-first', c.stop && 'c-act', c.cls)} onClick={c.stop ? (e) => e.stopPropagation() : undefined}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}
        </tr>)}
      </tbody>
    </table></div>
    {!filtered.length && (empty || <Empty title={q ? 'No matches' : 'No records'} sub={q ? `Nothing matches “${q}”. Try another search or clear filters.` : 'Records you add will appear here.'} />)}
    {filtered.length > pageSize && <div className="dt-pg"><span className="muted sm">{pg * pageSize + 1}–{Math.min(filtered.length, (pg + 1) * pageSize)} of {filtered.length}</span><div><Btn sm v="ghost" icon="left" disabled={pg === 0} onClick={() => setPage(pg - 1)} aria-label="Previous page" /><Btn sm v="ghost" icon="right" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)} aria-label="Next page" /></div></div>}
    {filtered.length > 0 && filtered.length <= pageSize && <div className="dt-pg"><span className="muted sm">{filtered.length} record{filtered.length > 1 ? 's' : ''}</span></div>}
  </div>;
}

// ---------------- Charts (SVG, sized to container) ----------------
export function useSize() {
  const ref = useRef(); const [w, setW] = useState(0);
  useEffect(() => { if (!ref.current) return; const ro = new ResizeObserver((e) => setW(Math.round(e[0].contentRect.width))); ro.observe(ref.current); return () => ro.disconnect(); }, []);
  return [ref, w];
}
export const PALETTE = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)'];
const niceMax = (v) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };

export function LineChart({ labels, series, height = 220, money, area, fmt }) {
  const [ref, W] = useSize(); const [hover, setHover] = useState(null);
  const H = height; const m = { l: W && W < 420 ? 42 : 52, r: 14, t: 12, b: 26 };
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.data)));
  const iw = Math.max(10, W - m.l - m.r), ih = H - m.t - m.b; const n = labels.length;
  const x = (i) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)); const y = (v) => m.t + ih - (v / max) * ih;
  const f = fmt || (money ? inrK : (v) => Math.round(v).toLocaleString('en-IN'));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const step = W < 420 ? Math.ceil(n / 4) : 1;
  const pick = (e) => { const r = e.currentTarget.getBoundingClientRect(); const px = e.clientX - r.left; let best = 0, bd = 1e9; labels.forEach((_, i) => { const d = Math.abs(x(i) - px); if (d < bd) { bd = d; best = i; } }); setHover(best); };
  return <div className="chart" ref={ref} style={{ height: H }} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
    {W > 0 && <svg width={W} height={H} onPointerMove={pick} onPointerDown={pick}>
      {ticks.map((t, i) => <g key={i}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" /><text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="axis">{f(t)}</text></g>)}
      {labels.map((l, i) => i % step === 0 && <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="axis">{l}</text>)}
      {series.map((s, si) => { const col = s.color || PALETTE[si]; const d = s.data.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(''); return <g key={si}>
        {area && si === 0 && <path d={`${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={col} opacity=".1" />}
        <path d={d} fill="none" stroke={col} strokeWidth={si === 0 ? 2.4 : 1.8} strokeDasharray={s.dash ? '5 4' : undefined} />
        {s.data.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 4 : 2.5} fill="var(--surface)" stroke={col} strokeWidth="2" />)}
      </g>; })}
      {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} className="hoverline" />}
    </svg>}
    {hover !== null && W > 0 && <div className="tip" style={{ left: Math.min(Math.max(x(hover) - 70, 0), Math.max(0, W - 150)), top: 4 }}><b>{labels[hover]}</b>{series.map((s, si) => <span key={si}><i style={{ background: s.color || PALETTE[si] }} />{s.name}: {money ? inr(s.data[hover]) : f(s.data[hover])}</span>)}</div>}
  </div>;
}

export function BarChart({ labels, series, height = 220, money, stacked, fmt }) {
  const [ref, W] = useSize(); const [hover, setHover] = useState(null);
  const H = height; const m = { l: W && W < 420 ? 42 : 52, r: 10, t: 12, b: 26 };
  const totals = labels.map((_, i) => (stacked ? series.reduce((a, s) => a + s.data[i], 0) : Math.max(...series.map((s) => s.data[i]))));
  const max = niceMax(Math.max(1, ...totals)); const iw = Math.max(10, W - m.l - m.r), ih = H - m.t - m.b; const n = labels.length;
  const bw = iw / n; const inner = Math.min(bw * 0.64, 46); const y = (v) => m.t + ih - (v / max) * ih;
  const f = fmt || (money ? inrK : (v) => Math.round(v).toLocaleString('en-IN'));
  const step = W < 420 ? Math.ceil(n / 5) : 1;
  return <div className="chart" ref={ref} style={{ height: H }} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
    {W > 0 && <svg width={W} height={H}>
      {[0, 0.25, 0.5, 0.75, 1].map((t, i) => <g key={i}><line x1={m.l} x2={W - m.r} y1={y(t * max)} y2={y(t * max)} className="grid" /><text x={m.l - 8} y={y(t * max) + 4} textAnchor="end" className="axis">{f(t * max)}</text></g>)}
      {labels.map((l, i) => { const x0 = m.l + i * bw + (bw - inner) / 2; let acc = 0; return <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
        <rect x={m.l + i * bw} y={m.t} width={bw} height={ih} fill="transparent" />
        {series.map((s, si) => { const v = s.data[i]; if (stacked) { const r = <rect key={si} x={x0} y={y(acc + v)} width={inner} height={Math.max(0, y(acc) - y(acc + v))} fill={s.color || PALETTE[si]} rx="2" opacity={hover === null || hover === i ? 1 : 0.55} />; acc += v; return r; } const w = inner / series.length; return <rect key={si} x={x0 + si * w} y={y(v)} width={Math.max(1, w - 2)} height={Math.max(0, y(0) - y(v))} fill={s.color || PALETTE[si]} rx="2" opacity={hover === null || hover === i ? 1 : 0.55} />; })}
        {i % step === 0 && <text x={m.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="axis">{l}</text>}
      </g>; })}
    </svg>}
    {hover !== null && W > 0 && <div className="tip" style={{ left: Math.min(Math.max(m.l + hover * bw + bw / 2 - 70, 0), Math.max(0, W - 150)), top: 4 }}><b>{labels[hover]}</b>{series.map((s, si) => <span key={si}><i style={{ background: s.color || PALETTE[si] }} />{s.name}: {money ? inr(s.data[hover]) : f(s.data[hover])}</span>)}</div>}
  </div>;
}

export function Donut({ data, size = 170, money, center }) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1; const r = size / 2 - 14; const C = 2 * Math.PI * r; let off = 0; const [h, setH] = useState(null);
  return <div className="donut" style={{ '--ds': size + 'px' }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth="22" />
      {data.map((d, i) => { const len = (d.value / total) * C; const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color || PALETTE[i % 7]} strokeWidth={h === i ? 26 : 22} strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} onPointerEnter={() => setH(i)} onPointerLeave={() => setH(null)} onPointerDown={() => setH(i)} />; off += len; return el; })}
      <text x="50%" y="47%" textAnchor="middle" className="donut-v">{h !== null ? (money ? inrK(data[h].value) : data[h].value) : center?.[0]}</text>
      <text x="50%" y="60%" textAnchor="middle" className="donut-l">{h !== null ? data[h].label.slice(0, 16) : center?.[1]}</text>
    </svg>
    <ul className="legend">{data.map((d, i) => <li key={i} onPointerEnter={() => setH(i)} onPointerLeave={() => setH(null)} onPointerDown={() => setH(i)}><i style={{ background: d.color || PALETTE[i % 7] }} /><span>{d.label}</span><b>{money ? inrK(d.value) : d.value}</b><em>{Math.round((d.value / total) * 100)}%</em></li>)}</ul>
  </div>;
}

export function HBars({ data, money, max, fmt }) {
  const mx = max || Math.max(1, ...data.map((d) => d.value));
  return <div className="hbars">{data.map((d, i) => <div className="hbar" key={i} onClick={d.onClick} style={{ cursor: d.onClick ? 'pointer' : undefined }}>
    <span className="hb-l" title={d.label}>{d.label}</span>
    <span className="hb-t"><span style={{ width: `${(d.value / mx) * 100}%`, background: d.color || 'var(--c1)' }} /></span>
    <b className="hb-v">{fmt ? fmt(d.value, d) : money ? inrK(d.value) : d.value}</b>
  </div>)}</div>;
}
export const Legend = ({ items }) => <div className="leg">{items.map((it, i) => <span key={i}><i style={{ background: it.color || PALETTE[i], ...(it.dash ? { background: 'none', borderTop: '2px dashed ' + (it.color || PALETTE[i]), height: 0 } : {}) }} />{it.label}</span>)}</div>;

export const Avatar = ({ name, s = 28 }) => { const ini = (name || '?').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); const hue = [...(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360; return <span className="av" style={{ width: s, height: s, fontSize: s * 0.38, background: `hsl(${hue} 45% 92%)`, color: `hsl(${hue} 45% 28%)` }}>{ini}</span>; };
export const Money = ({ v, dec = 0, className }) => <span className={cx('money', className)}>{inr(v, dec)}</span>;
export const D = ({ d }) => <span className="nowrap">{fmtDate(d)}</span>;

// form validation helper: returns {} or {field: msg}
export function validate(values, rules) {
  const e = {};
  for (const [k, r] of Object.entries(rules)) {
    const v = values[k];
    if (r.req && (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length))) e[k] = r.msg || 'Required';
    else if (r.min !== undefined && v !== '' && Number(v) < r.min) e[k] = `Must be at least ${r.min}`;
    else if (r.pattern && v && !r.pattern.test(v)) e[k] = r.msg || 'Invalid format';
  }
  return e;
}

// Generic form modal: fields [{k,label,type,options,req,span,hint,min,placeholder}]
export function FormModal({ title, sub, fields, initial = {}, onSave, onClose, ok = 'Save', size = 'md', extra, validateFn }) {
  const [v, setV] = useState(() => { const o = {}; for (const f of fields) o[f.k] = initial[f.k] ?? (f.type === 'toggle' ? false : ''); return { ...initial, ...o }; });
  const [err, setErr] = useState({});
  const set = (k, x) => setV((p) => ({ ...p, [k]: x }));
  const submit = (e) => { e?.preventDefault?.(); const rules = {}; for (const f of fields) if ((!f.show || f.show(v)) && (f.req || f.min !== undefined)) rules[f.k] = { req: f.req, min: f.min }; const e2 = { ...validate(v, rules), ...(validateFn ? validateFn(v) : {}) }; setErr(e2); if (Object.keys(e2).length) return; if (onSave(v) !== false) onClose(); };
  return <Modal open title={title} sub={sub} size={size} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={submit}>{ok}</Btn></>}>
    <form className="grid2" onSubmit={submit}>
      {fields.map((f) => { if (f.show && !f.show(v)) return null; const common = { id: 'f-' + f.k, value: v[f.k], onChange: (e) => set(f.k, e.target.value), placeholder: f.placeholder };
        let input;
        if (f.type === 'number') input = <Num id={'f-' + f.k} value={v[f.k]} onChange={(x) => set(f.k, x)} />;
        else if (f.type === 'date') input = <DateIn {...common} />;
        else if (f.type === 'select') input = <Select {...common} placeholder={f.req ? 'Select…' : f.placeholder ?? 'None'} options={typeof f.options === 'function' ? f.options(v) : f.options} />;
        else if (f.type === 'textarea') input = <Textarea {...common} />;
        else if (f.type === 'toggle') input = <Toggle checked={v[f.k]} onChange={(x) => set(f.k, x)} label={f.toggleLabel} />;
        else if (f.type === 'seg') input = <Seg options={f.options} value={v[f.k]} onChange={(x) => set(f.k, x)} />;
        else input = <Input {...common} type={f.type || 'text'} />;
        return <Field key={f.k} label={f.label} req={f.req} error={err[f.k]} hint={typeof f.hint === 'function' ? f.hint(v) : f.hint} span={f.span}>{input}</Field>; })}
      {extra && <div className="span-3">{extra(v, set)}</div>}
      <button type="submit" hidden />
    </form>
  </Modal>;
}

export const Next = ({ children }) => children ? <div className="next"><Icon n="right" s={15} /><span><b>Next step · </b>{children}</span></div> : null;
