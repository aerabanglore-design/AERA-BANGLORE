'use client';
import React, { useState } from 'react';
import { useApp, Seg, Toggle, Btn, Badge, Card, Kpi, PageHead, DataTable, Modal, Drawer, Field, Input, Num, DateIn, Select, Textarea, Tabs, KV, Empty, D, Icon, Menu, FormModal, HBars, validate } from '@/components/ui/index';
import { TODAY, inr, fmtDate, addDays, sum, uid } from '@/lib/domain/util';
import { find, audit, notify } from '@/lib/domain/engine';
import { moneyOpts, fromMoney, moneyLabel, firstOf, itemTypes, BASE_ITEM_TYPES } from '@/lib/domain/lookups';
import { custName, empName, prodName, custOpts, empOpts } from '@/lib/domain/lookups';

const move = (d, productId, qty, type, notes, extra = {}) => { const p = find(d.products, productId); p.stock += qty; d.movements.unshift({ id: uid('SM-', d.movements, 4), productId, qty, type, jobId: '', customerId: '', employeeId: d.session.userId, date: TODAY, notes, ...extra }); if (p.stock <= p.min && qty < 0) notify(d, 'Low stock', `${p.name} is low`, `${p.stock} left (min ${p.min})`, { page: 'bottle-inventory' }); };

export function Catalogue() {
  const { db, act } = useApp(); const [m, setM] = useState(null);
  const rows = db.products.map((p) => ({ ...p, sup: find(db.suppliers, p.supplierId)?.name, margin: p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0, used: db.subscriptions.filter((s) => s.fragranceId === p.id && s.status === 'Active').length }));
  return <>
    <PageHead title="Fragrance catalogue" sub="Products, pricing and suppliers."><Btn v="primary" icon="plus" onClick={() => setM({})}>Add product</Btn></PageHead>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => setM(r)} searchKeys={['name', 'sku', 'category', 'sup']} filters={[{ key: 'category', label: 'Category', options: db.settings.inventory.categories }, { key: 'status', label: 'Status', options: ['Active', 'Discontinued'] }]}
      columns={[{ key: 'name', label: 'Product', render: (r) => <><b>{r.name}</b><div className="muted sm">{r.id} · {r.sku}</div></> }, { key: 'category', label: 'Category' }, { key: 'size', label: 'Size', hideSm: true }, { key: 'sup', label: 'Supplier', hideSm: true }, { key: 'cost', label: 'Cost', num: true, render: (r) => inr(r.cost) }, { key: 'price', label: 'Price', num: true, render: (r) => inr(r.price) }, { key: 'margin', label: 'Margin', num: true, render: (r) => r.margin + '%', hideSm: true }, { key: 'used', label: 'Active subs', num: true }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> }]} /></Card>
    {m && <FormModal title={m.id ? `Edit ${m.name}` : 'Add product'} initial={m.id ? m : { size: '500 ml', status: 'Active', category: 'Fresh', min: 15, stock: 0, supplierId: db.suppliers[0]?.id || '' }} onClose={() => setM(null)}
      fields={[{ k: 'name', label: 'Product name', req: true }, { k: 'sku', label: 'SKU', req: true }, { k: 'category', label: 'Fragrance category', type: 'select', options: db.settings.inventory.categories, req: true }, { k: 'size', label: 'Bottle size', type: 'select', options: ['300 ml', '500 ml', '1 L'] }, { k: 'supplierId', label: 'Supplier', type: 'select', options: db.suppliers.map((s) => ({ value: s.id, label: s.name })) }, { k: 'status', label: 'Status', type: 'select', options: ['Active', 'Discontinued'] }, { k: 'cost', label: 'Purchase cost (₹)', type: 'number', req: true, min: 0 }, { k: 'price', label: 'Selling price (₹)', type: 'number', req: true, min: 0 }, { k: 'min', label: 'Minimum stock level', type: 'number', min: 0 }, ...(m.id ? [] : [{ k: 'stock', label: 'Opening stock', type: 'number', min: 0 }])]}
      onSave={(v) => act((d) => { const data = { ...v, cost: +v.cost, price: +v.price, min: +v.min || 0 }; if (m.id) { const { stock, ...rest } = data; Object.assign(find(d.products, m.id), rest); } else { const id = uid('FR', d.products, 3); d.products.push({ ...data, id, stock: 0 }); if (+v.stock) move(d, id, +v.stock, 'Opening stock', 'Initial stock'); } }, 'Product saved')} />}
  </>;
}

export function BottleInventory() {
  const { db, act, go } = useApp(); const [m, setM] = useState(null); const [item, setItem] = useState(null);
  const committed = (pid) => sum(db.jobs.filter((j) => ['Scheduled', 'Assigned', 'Accepted', 'In Progress', 'Rescheduled'].includes(j.status) && j.date <= addDays(TODAY, 14) && find(db.subscriptions, j.subId)?.fragranceId === pid), (j) => j.expected);
  const rows = db.products.map((p) => ({ ...p, type: p.type || 'Refill', value: p.stock * p.cost, need: committed(p.id), state: p.stock <= 0 ? 'Out of stock' : p.stock <= p.min ? 'Low' : 'In stock' }));
  const allTypes = itemTypes(db);
  const types = { adjust: ['Stock adjustment', 0], damage: ['Damaged stock', -1] };
  const prefixOf = (t) => (t === 'Machine' ? 'MAC' : t === 'Battery' ? 'BAT' : t === 'Refill' ? 'FR' : 'ITM');
  return <>
    <PageHead title="Stock" sub="Machines, refills, batteries and custom items. Purchases add stock; installations and renewal visits take it out."><Btn icon="plus" onClick={() => setItem({})}>New item</Btn><Btn icon="edit" onClick={() => setM({ type: 'adjust' })}>Adjust stock</Btn><Btn v="primary" icon="cart" onClick={() => go('purchase-orders', { new: true })}>Buy stock</Btn></PageHead>
    <div className="kpis"><Kpi label="Items on hand" value={sum(rows, (r) => r.stock)} /><Kpi label="Inventory value (cost)" value={inr(sum(rows, (r) => r.value))} sub={db.settings.inventory.valuation} /><Kpi label="Low / out of stock" value={rows.filter((r) => r.state !== 'In stock').length} tone="red" /><Kpi label="Needed next 14 days" value={sum(rows, (r) => r.need)} sub="from open jobs" /></div>
    <div className="grid-2-1">
      <Card pad={false}><DataTable rows={rows} onRow={(r) => setItem(r)} searchKeys={['name', 'sku', 'type']} filters={[{ key: 'type', label: 'Type', options: allTypes }, { key: 'state', label: 'Stock', options: ['In stock', 'Low', 'Out of stock'] }]} initialSort={{ key: 'type', dir: 'desc' }}
        columns={[{ key: 'type', label: 'Type', render: (r) => r.type }, { key: 'name', label: 'Item', render: (r) => <><b>{r.name}</b><div className="muted sm">cost {inr(r.cost)}</div></> }, { key: 'stock', label: 'On hand', num: true, render: (r) => <b className={r.state !== 'In stock' ? 't-red' : ''}>{r.stock}</b> }, { key: 'min', label: 'Min', num: true }, { key: 'need', label: 'Next 14d', num: true, render: (r) => <span className={r.need > r.stock ? 't-red' : ''}>{r.need}</span> }, { key: 'value', label: 'Value', num: true, render: (r) => inr(r.value), hideSm: true }, { key: 'state', label: 'Status', render: (r) => <Badge s={r.state} /> },
          { key: 'a', label: '', nosort: true, stop: true, render: (r) => <Menu items={Object.entries(types).map(([k, [l]]) => ({ label: l, onClick: () => setM({ type: k, productId: r.id }) }))} /> }]} /></Card>
      <Card title="Lowest stock"><HBars data={rows.slice().sort((a, b) => (a.min ? a.stock / a.min : a.stock) - (b.min ? b.stock / b.min : b.stock)).slice(0, 10).map((r) => ({ label: r.name, value: r.stock, color: r.stock <= r.min ? 'var(--r)' : 'var(--c1)' }))} fmt={(v) => `${v}`} /></Card>
    </div>
    {item && <FormModal title={item.id ? `Edit ${item.name}` : 'New stock item'} initial={item.id ? { ...item, type: item.type || 'Refill', customType: '' } : { type: 'Refill', customType: '', min: 10, stock: 0, status: 'Active' }} onClose={() => setItem(null)}
      fields={[
        { k: 'type', label: 'Type', type: 'select', options: [...allTypes.map((t) => ({ value: t, label: t })), { value: '__new__', label: '+ Add new type…' }], req: true },
        { k: 'customType', label: 'New type name', req: true, show: (v) => v.type === '__new__', placeholder: 'e.g. Spare part, Packaging' },
        { k: 'name', label: 'Name', req: true },
        { k: 'cost', label: 'Buying cost (₹)', type: 'number', req: true, min: 0 },
        { k: 'min', label: 'Alert when stock below', type: 'number', min: 0 },
        ...(item.id ? [] : [{ k: 'stock', label: 'Opening stock', type: 'number', min: 0 }]),
      ]}
      validateFn={(v) => (v.type === '__new__' && !v.customType?.trim() ? { customType: 'Enter a type name' } : {})}
      onSave={(v) => act((d) => {
        const type = (v.type === '__new__' ? v.customType : v.type).trim();
        d.settings.inventory = d.settings.inventory || {};
        if (!itemTypes(d).includes(type)) d.settings.inventory.itemTypes = [...(d.settings.inventory.itemTypes || BASE_ITEM_TYPES), type];
        const data = { type, name: v.name.trim(), cost: +v.cost, min: +v.min || 0 };
        if (item.id) Object.assign(find(d.products, item.id), data);
        else {
          const pfx = prefixOf(type);
          const id = uid(pfx, d.products.filter((p) => p.id.startsWith(pfx)), pfx === 'FR' ? 3 : 2);
          d.products.push({ ...data, id, sku: '', category: type, size: '', supplierId: '', price: 0, stock: 0, status: 'Active' });
          if (+v.stock > 0) move(d, id, +v.stock, 'Opening stock', 'Initial stock');
        }
      }, 'Item saved')} />}
    {m && <FormModal title={types[m.type][0]} initial={{ productId: m.productId || '', qty: '', mode: 'Increase', from: 'Main store', to: 'Technician van', type: m.type }} onClose={() => setM(null)}
      fields={[{ k: 'type', label: 'Action', type: 'select', options: Object.entries(types).map(([k, [l]]) => ({ value: k, label: l })), req: true }, { k: 'productId', label: 'Product', type: 'select', options: db.products.map((p) => ({ value: p.id, label: `${p.name} (${p.stock})` })), req: true }, { k: 'qty', label: 'Quantity', type: 'number', req: true, min: 1 },
        { k: 'mode', label: 'Direction', type: 'select', options: ['Increase', 'Decrease'], show: (v) => v.type === 'adjust' }, { k: 'from', label: 'From', show: (v) => v.type === 'transfer' }, { k: 'to', label: 'To', show: (v) => v.type === 'transfer' }, { k: 'customerId', label: 'Customer', type: 'select', options: custOpts(db), show: (v) => v.type === 'return' || v.type === 'allocate' }, { k: 'notes', label: 'Notes / reason', req: true, span: 2 }]}
      validateFn={(v) => { const p = find(db.products, v.productId); const sign = v.type === 'adjust' ? (v.mode === 'Decrease' ? -1 : 1) : types[v.type][1]; return p && sign < 0 && +v.qty > p.stock ? { qty: `Only ${p.stock} on hand` } : {}; }}
      onSave={(v) => act((d) => { const [label, s] = types[v.type]; if (v.type === 'transfer') { d.movements.unshift({ id: uid('SM-', d.movements, 4), productId: v.productId, qty: 0, type: 'Stock transfer', jobId: '', customerId: '', employeeId: d.session.userId, date: TODAY, notes: `${v.qty} bottles ${v.from} → ${v.to}. ${v.notes}` }); return; } const sign = v.type === 'adjust' ? (v.mode === 'Decrease' ? -1 : 1) : s; move(d, v.productId, sign * +v.qty, label, v.notes, { customerId: v.customerId || '' }); audit(d, label, v.productId, `${sign * v.qty} · ${v.notes}`); }, 'Stock movement recorded')} />}
  </>;
}

export function StockMovements() {
  const { db, open } = useApp();
  const rows = db.movements.map((m) => ({ ...m, pname: prodName(db, m.productId), cname: m.customerId ? custName(db, m.customerId) : '', ename: empName(db, m.employeeId) }));
  return <>
    <PageHead title="Stock movements" sub="Every change to bottle stock, with the job, customer and employee behind it." />
    <Card pad={false}><DataTable rows={rows} searchKeys={['id', 'pname', 'cname', 'jobId', 'notes']} initialSort={{ key: 'date', dir: 'desc' }} onRow={(r) => r.jobId && open('job', r.jobId)} filters={[{ key: 'type', label: 'Type', options: [...new Set(rows.map((r) => r.type))] }, { key: 'pname', label: 'Product', options: db.products.map((p) => p.name) }]}
      columns={[{ key: 'id', label: 'Movement' }, { key: 'date', label: 'Date', render: (r) => <D d={r.date} /> }, { key: 'pname', label: 'Product' }, { key: 'qty', label: 'Qty', num: true, render: (r) => <b className={r.qty < 0 ? 't-red' : ''}>{r.qty > 0 ? '+' : ''}{r.qty}</b> }, { key: 'type', label: 'Type' }, { key: 'jobId', label: 'Job', render: (r) => r.jobId || '—', hideSm: true }, { key: 'cname', label: 'Customer', hideSm: true }, { key: 'ename', label: 'Employee', hideSm: true }, { key: 'notes', label: 'Notes', hideSm: true }]} /></Card>
  </>;
}

export function Suppliers() {
  const { db, act, go } = useApp(); const [m, setM] = useState(null); const [view, setView] = useState(null);
  const rows = db.suppliers.map((s) => { const pos = db.pos.filter((p) => p.supplierId === s.id); return { ...s, pos: pos.length, spend: sum(pos.filter((p) => p.status === 'Received'), poTotal), due: sum(pos, poDue) }; });
  return <>
    <PageHead title="Suppliers" sub="Fragrance, device and packaging suppliers."><Btn v="primary" icon="plus" onClick={() => setM({})}>Add supplier</Btn></PageHead>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => setView(r)} searchKeys={['name', 'contact', 'city', 'category']}
      columns={[{ key: 'name', label: 'Supplier', render: (r) => <><b>{r.name}</b><div className="muted sm">{r.contact} · {r.phone}</div></> }, { key: 'category', label: 'Supplies' }, { key: 'city', label: 'City', hideSm: true }, { key: 'terms', label: 'Terms', hideSm: true }, { key: 'pos', label: 'POs', num: true }, { key: 'spend', label: 'Purchased', num: true, render: (r) => inr(r.spend) }, { key: 'due', label: 'Payable', num: true, render: (r) => (r.due ? <b className="t-red">{inr(r.due)}</b> : '—') }]} /></Card>
    {view && <Drawer open title={view.name} sub={`${view.city} · ${view.category}`} onClose={() => setView(null)} footer={<div className="row gap"><Btn icon="edit" onClick={() => { setM(view); setView(null); }}>Edit</Btn><Btn v="primary" icon="cart" onClick={() => go('purchase-orders', { supplierId: view.id })}>New PO</Btn></div>}>
      <KV items={[['Contact', view.contact], ['Phone', view.phone], ['Email', view.email], ['GSTIN', view.gstin], ['Payment terms', view.terms]]} />
      <h4 className="mt">Purchase history</h4>{db.pos.filter((p) => p.supplierId === view.id).map((p) => <div key={p.id} className="row gap" style={{ padding: '6px 0' }}><b>{p.id}</b><span className="muted sm grow">{fmtDate(p.date)}</span><Badge s={p.status} /><span className="num">{inr(poTotal(p))}</span></div>)}
    </Drawer>}
    {m && <FormModal title={m.id ? `Edit ${m.name}` : 'Add supplier'} initial={{ ...m, opening: m.id ? find(db.pos, 'OB-' + m.id)?.openingAmount || 0 : 0 }} onClose={() => setM(null)} fields={[{ k: 'name', label: 'Name', req: true }, { k: 'contact', label: 'Contact person', req: true }, { k: 'phone', label: 'Phone', req: true }, { k: 'email', label: 'Email' }, { k: 'city', label: 'City' }, { k: 'gstin', label: 'GSTIN' }, { k: 'terms', label: 'Payment terms', type: 'select', options: ['Advance', 'Net 15', 'Net 30', 'Net 45'] }, { k: 'category', label: 'Supplies', type: 'select', options: ['Fragrance oils', 'Diffuser devices', 'Bottles & packaging', 'Other'] }, { k: 'opening', label: 'Opening balance we owe (₹)', type: 'number', hint: `Owed before ${fmtDate(db.books.start)}` }]}
      onSave={(v) => act((d) => { const { opening, ...rest } = v; let sid = m.id; if (sid) Object.assign(find(d.suppliers, sid), rest); else { sid = uid('SUP', d.suppliers, 2); d.suppliers.push({ ...rest, id: sid }); }
        const amt = +opening || 0; const ob = find(d.pos, 'OB-' + sid);
        if (ob) { ob.openingAmount = Math.max(amt, poPaid(ob)); if (!ob.openingAmount) d.pos = d.pos.filter((p) => p !== ob); }
        else if (amt > 0) d.pos.push({ id: 'OB-' + sid, isOpening: true, supplierId: sid, billNo: 'Opening balance', date: d.books.start, received: d.books.start, payMode: 'Credit', items: [], openingAmount: amt, status: 'Received', payments: [], notes: 'Owed before books start' }); }, 'Supplier saved')} />}
  </>;
}

export const poNet = (p) => (p.isOpening ? p.openingAmount : sum(p.items, (i) => i.qty * i.cost) + (p.devices || 0) * (p.deviceCost || 0));
export const poTotal = (p) => (p.isOpening ? p.openingAmount : Math.round(poNet(p) * (p.gst === false ? 1 : 1.18) * 100) / 100);
export const poPaid = (p) => ((p.payments || []).length ? sum(p.payments, (x) => x.amount) : p.paid ? poTotal(p) : 0);
export const poDue = (p) => (p.status === 'Received' ? Math.max(0, Math.round((poTotal(p) - poPaid(p)) * 100) / 100) : 0);
const itemName = (db, i) => (i.productId ? prodName(db, i.productId) : `${i.model} (machine)`);
// Goods in: refills & batteries into stock, machines registered with serials
function receiveGoods(d, po, date) {
  po.status = 'Received'; po.received = date;
  for (const i of po.items) {
    if (i.productId) move(d, i.productId, i.qty, 'Purchase receipt', `${po.id} received`);
  }
  if (po.payMode !== 'Credit' && !(po.payments || []).length) po.payments = [{ date, amount: poTotal(po), method: po.payMode === 'Cash' ? 'Cash' : 'Bank', bankId: po.bankId }];
}
function POForm({ preset = {}, onClose }) {
  const { db, act } = useApp();
  const [f, setF] = useState({ supplierId: preset.supplierId || db.suppliers[0]?.id || '', billNo: '', date: TODAY, payMode: 'Credit', gst: true, received: true, notes: '' });
  const [items, setItems] = useState([{ kind: 'Refill', productId: db.products.find((p) => (p.type || 'Refill') === 'Refill' && p.stock <= p.min)?.id || firstOf(db, 'Refill'), model: '', qty: 24, cost: '' }]); const [err, setErr] = useState('');
  const costOf = (i) => (i.cost !== '' && i.cost != null ? +i.cost : find(db.products, i.productId)?.cost || 0);
  const setItem = (k, key, v) => setItems(items.map((x, j) => (j === k ? { ...x, [key]: v, ...(key === 'kind' ? { productId: firstOf(db, v), cost: '' } : key === 'productId' ? { cost: '' } : {}) } : x)));
  const net = sum(items, (i) => (i.qty || 0) * costOf(i)); const total = net * (f.gst ? 1.18 : 1);
  const save = () => { if (!f.supplierId) return setErr('Add a supplier first (Purchases & Stock → Suppliers)'); if (items.some((i) => !i.productId)) return setErr('Every line needs an item. Add items under Stock first.'); if (!items.length || items.some((i) => !(i.qty > 0))) return setErr('Every line needs a quantity');
    act((d) => { const id = uid('PO-', d.pos, 4); const po = { id, supplierId: f.supplierId, billNo: f.billNo, date: f.date, received: null, payMode: f.payMode, bankId: f.payMode === 'Bank' ? f.bankId || db.bankAccounts[0]?.id : undefined, gst: f.gst, items: items.map((i) => ({ kind: i.kind, productId: i.productId, qty: +i.qty, cost: costOf(i) })), status: 'Ordered', payments: [], notes: f.notes };
      d.pos.unshift(po); if (f.received) receiveGoods(d, po, f.date); audit(d, 'Purchase recorded', id, `${find(d.suppliers, f.supplierId).name} · ${f.payMode}`); }, f.received ? `Purchase saved · stock updated · ${f.payMode === 'Credit' ? 'supplier payable added' : 'paid ' + f.payMode.toLowerCase()}` : 'Order saved; receive it when goods arrive'); onClose(); };
  return <Modal open size="lg" title="New purchase" sub="Machines, refills and batteries. Pay now in cash/bank, or buy on credit and pay the supplier later." onClose={onClose} footer={<><span className="grow">{f.gst ? 'Total incl. 18% GST' : 'Total (no GST bill)'} <b>{inr(total)}</b></span><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" onClick={save}>Save purchase</Btn></>}>
    <div className="grid3"><Field label="Supplier" req><Select options={db.suppliers.map((s) => ({ value: s.id, label: s.name }))} value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })} /></Field><Field label="Supplier bill no."><Input value={f.billNo} onChange={(e) => setF({ ...f, billNo: e.target.value })} /></Field><Field label="Date"><DateIn value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="Payment" span={2}><Seg options={[{ value: 'Credit', label: 'On credit (pay later)' }, { value: 'Cash', label: 'Paid cash' }, { value: 'Bank', label: 'Paid bank/UPI' }]} value={f.payMode} onChange={(v) => setF({ ...f, payMode: v })} /></Field>
      {f.payMode === 'Bank' && <Field label="From account"><Select options={db.bankAccounts.map((b) => ({ value: b.id, label: b.name }))} value={f.bankId || db.bankAccounts[0]?.id} onChange={(e) => setF({ ...f, bankId: e.target.value })} /></Field>}
      <Field label="Bill type"><Seg options={[{ value: true, label: 'GST bill' }, { value: false, label: 'No GST' }]} value={f.gst} onChange={(v) => setF({ ...f, gst: v })} /></Field></div>
    <div className="scroll"><table className="tbl tbl-d"><thead><tr><th style={{ width: 140 }}>Type</th><th>Product / item</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 120 }}>Unit cost</th><th className="num">Line</th><th /></tr></thead><tbody>{items.map((it, k) => <tr key={k}>
      <td><Select options={itemTypes(db)} value={it.kind} onChange={(e) => setItem(k, 'kind', e.target.value)} /></td>
      <td><Select options={db.products.filter((p) => (p.type || 'Refill') === it.kind).map((p) => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))} placeholder="Select item…" value={it.productId} onChange={(e) => setItem(k, 'productId', e.target.value)} /></td>
      <td><Num value={it.qty} onChange={(v) => setItem(k, 'qty', v)} /></td><td><Num value={it.cost === '' ? costOf(it) : it.cost} onChange={(v) => setItem(k, 'cost', v)} /></td><td className="num">{inr((it.qty || 0) * costOf(it))}</td><td><Btn sm v="ghost" icon="trash" aria-label="Remove line" onClick={() => setItems(items.filter((_, j) => j !== k))} /></td></tr>)}</tbody></table></div>
    {err && <span className="ferr">{err}</span>}
    <div className="row gap wrap">{itemTypes(db).filter((t) => firstOf(db, t)).map((t) => <Btn key={t} sm icon="plus" onClick={() => setItems([...items, { kind: t, productId: firstOf(db, t), qty: t === 'Battery' ? 50 : t === 'Refill' ? 12 : 1, cost: '' }])}>{t} line</Btn>)}<span className="grow" /><Toggle checked={f.received} onChange={(v) => setF({ ...f, received: v })} label="Goods received now" /></div>
    <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
  </Modal>;
}
export function PurchaseOrders({ params }) {
  const { db, act, confirm } = useApp(); const [form, setForm] = useState(!!(params?.supplierId || params?.new)); const [view, setView] = useState(null); const [pay, setPay] = useState(null); const [payMethod, setPayMethod] = useState(db.bankAccounts[0]?.id || 'Cash');
  const rows = db.pos.map((p) => ({ ...p, sname: find(db.suppliers, p.supplierId)?.name, total: poTotal(p), due: poDue(p), what: [...new Set(p.items.map((i) => i.kind))].join(' + ') || 'Machines', payst: p.status === 'Received' ? (poDue(p) <= 0.5 ? 'Paid' : poPaid(p) > 0 ? 'Partially Paid' : 'Unpaid') : '—' }));
  const recv = async (p) => { if (!(await confirm({ title: `Receive ${p.id}?`, body: 'Machines, refills and batteries go into stock.', ok: 'Mark received' }))) return; act((d) => { receiveGoods(d, find(d.pos, p.id), TODAY); audit(d, 'Goods received', p.id, ''); }, 'Goods received · stock updated'); };
  const v = view && rows.find((r) => r.id === view);
  const mk = TODAY.slice(0, 7);
  return <>
    <PageHead title="Purchases" sub="Buy machines, refills and batteries on credit or for cash. Unpaid bills become supplier payables in the books."><Btn v="primary" icon="plus" onClick={() => setForm(true)}>New purchase</Btn></PageHead>
    <div className="kpis"><Kpi label="Bought this month" value={inr(sum(rows.filter((r) => r.status === 'Received' && (r.received || '').startsWith(mk)), (r) => r.total))} /><Kpi label="On credit (owed to suppliers)" value={inr(sum(db.pos, poDue))} sub="incl. GST, after part payments" tone="amber" /><Kpi label="Paid cash this month" value={inr(sum(db.pos.flatMap((p) => p.payments || []).filter((x) => x.method === 'Cash' && x.date.startsWith(mk)), (x) => x.amount))} /><Kpi label="Ordered, not received" value={rows.filter((r) => r.status === 'Ordered').length} /></div>
    <Card pad={false}><DataTable rows={rows} onRow={(r) => setView(r.id)} searchKeys={['id', 'sname', 'billNo', 'what']} initialSort={{ key: 'date', dir: 'desc' }} filters={[{ key: 'payMode', label: 'Bought on', options: ['Credit', 'Cash', 'Bank'] }, { key: 'payst', label: 'Payment', options: ['Paid', 'Partially Paid', 'Unpaid'] }, { key: 'status', label: 'Status', options: ['Ordered', 'Received'] }]}
      columns={[{ key: 'id', label: 'Purchase', render: (r) => <><b>{r.id}</b><div className="muted sm">{r.billNo || 'no bill no.'}</div></> }, { key: 'sname', label: 'Supplier' }, { key: 'what', label: 'Items' }, { key: 'date', label: 'Date', render: (r) => <D d={r.received || r.date} /> }, { key: 'payMode', label: 'Bought on', render: (r) => <Badge s={r.payMode === 'Credit' ? 'Credit' : r.payMode} tone={r.payMode === 'Credit' ? 'amber' : 'green'} /> }, { key: 'total', label: 'Total', num: true, render: (r) => inr(r.total) }, { key: 'due', label: 'Balance', num: true, render: (r) => (r.due ? <b className="t-red">{inr(r.due)}</b> : '—') }, { key: 'status', label: 'Status', render: (r) => <Badge s={r.status === 'Ordered' ? 'Ordered' : r.payst} tone={r.status === 'Ordered' ? 'blue' : undefined} /> }]} /></Card>
    {form && <POForm preset={params || {}} onClose={() => setForm(false)} />}
    {v && <Drawer open title={v.id} badge={<Badge s={v.status === 'Ordered' ? 'Ordered' : v.payst} tone={v.status === 'Ordered' ? 'blue' : undefined} />} sub={`${v.sname} · ${v.payMode === 'Credit' ? 'bought on credit' : 'paid ' + v.payMode.toLowerCase()} · ${fmtDate(v.date)}`} onClose={() => setView(null)} footer={<div className="row wrap gap">
      {v.status === 'Ordered' && <Btn v="primary" icon="package" onClick={() => recv(v)}>Mark goods received</Btn>}
      {v.due > 0.5 && <Btn v="primary" icon="wallet" onClick={() => setPay(String(v.due))}>Pay supplier</Btn>}
    </div>}>
      <div className="scroll"><table className="tbl tbl-d"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Cost</th><th className="num">Line</th></tr></thead><tbody>{v.items.map((i, k) => <tr key={k}><td>{itemName(db, i)}</td><td className="num">{i.qty}</td><td className="num">{inr(i.cost)}</td><td className="num">{inr(i.qty * i.cost)}</td></tr>)}{v.devices > 0 && <tr><td>Machines</td><td className="num">{v.devices}</td><td className="num">{inr(v.deviceCost)}</td><td className="num">{inr(v.devices * v.deviceCost)}</td></tr>}<tr><td colSpan="3">Subtotal</td><td className="num">{inr(poNet(v))}</td></tr><tr><td colSpan="3">{v.gst === false ? 'No GST' : 'GST 18% (input credit)'}</td><td className="num">{inr(v.total - poNet(v))}</td></tr><tr className="rowsub"><td colSpan="3">Total</td><td className="num">{inr(v.total)}</td></tr></tbody></table></div>
      <h4 className="mt">Payments to supplier</h4>{(v.payments || []).length ? <ul className="timeline">{v.payments.map((x, k) => <li key={k}><span className="muted sm">{fmtDate(x.date)} · {moneyLabel(db, x.method || 'Bank', x.bankId)}</span>{inr(x.amount)}</li>)}</ul> : <p className="muted">{v.status === 'Received' ? 'Nothing paid yet. Full amount is owed.' : 'Not received yet.'}</p>}
      {v.status === 'Received' && <p><b>Balance owed: {inr(v.due)}</b></p>}
      {pay !== null && <Modal open title={`Pay ${v.sname}`} sub={`${v.id} · balance ${inr(v.due)}`} onClose={() => setPay(null)} footer={<><Btn onClick={() => setPay(null)}>Cancel</Btn><Btn v="primary" disabled={!(+pay > 0) || +pay > v.due + 0.5} onClick={() => { act((d) => { const x = find(d.pos, v.id); x.payments = [...(x.payments || []), { date: TODAY, amount: +pay, ...fromMoney(payMethod) }]; audit(d, 'Supplier payment', v.id, `${v.sname} ${inr(+pay)} ${moneyLabel(d, fromMoney(payMethod).method, payMethod)}`); }, 'Supplier payment recorded in the books'); setPay(null); }}>Record payment</Btn></>}><Field label="Amount (₹)" hint="Part payments are fine."><Num value={pay} onChange={(x) => setPay(String(x))} /></Field><Field label="Paid from"><Select options={moneyOpts(db)} value={payMethod} onChange={(e) => setPayMethod(e.target.value)} /></Field></Modal>}
    </Drawer>}
  </>;
}

export const PAGES = { catalogue: Catalogue, 'bottle-inventory': BottleInventory, 'stock-movements': StockMovements, suppliers: Suppliers, 'purchase-orders': PurchaseOrders };
