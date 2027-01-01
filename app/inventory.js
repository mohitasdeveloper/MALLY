'use client';
import { useState } from 'react';
import { sb, run, toast } from '../lib/supabase';
import { money, r2 } from '../lib/reports';

const BLANK = { name: '', sku: '', barcode: '', grp: '', unit: 'Nos', note: '', buy_price: '', sell_price: '', reorder_level: '', open_qty: '', open_rate: '' };
const COLS = Object.keys(BLANK);
const TEXT = COLS.slice(0, 6);
const UNITS = ['Nos', 'Pcs', 'Box', 'Pack', 'Dozen', 'Kg', 'g', 'Ltr', 'ml', 'Mtr'];

export const stockQty = (item, vouchers) => +vouchers.reduce((a, v) => a + v.stock_moves.reduce((b, m) => b + (m.item_id === item.id ? +m.qty : 0), 0), +item.open_qty).toFixed(3);
const status = (i, n) => n <= 0 ? ['out', 'Out of stock'] : n <= i.reorder_level ? ['low', 'Low'] : ['', 'In stock'];

export function LowStock({ data }) {
  const low = data.items.filter(i => i.reorder_level > 0 && stockQty(i, data.vouchers) <= i.reorder_level);
  return low.length ? <p className="panel warn"><b>Reorder now:</b> {low.map(i => i.name + ' (' + stockQty(i, data.vouchers) + ' ' + i.unit + ')').join(', ')}</p> : null;
}

const parse = text => text.trim().split(/\r?\n/).map(line => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map(m => m[1].startsWith('"') ? m[1].slice(1, -1).replace(/""/g, '"') : m[1].trim()));

export default function Items({ co, data, reload, remove, Table }) {
  const { items, vouchers } = data;
  const [form, setForm] = useState(null);
  const [past, setPast] = useState(null);
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('');
  const groups = [...new Set(items.map(i => i.grp).filter(Boolean))].sort();
  const clean = source => Object.fromEntries(COLS.map(k => [k, TEXT.includes(k) ? String(source[k] ?? '').trim() || (k === 'unit' ? 'Nos' : null) : Number(String(source[k] || 0).replace(/,/g, ''))]));

  async function save(e) {
    e.preventDefault();
    const again = e.nativeEvent.submitter?.value === 'more';
    const row = clean(form);
    if (!row.name) return toast('Enter the item name', true);
    await run(form.id ? sb.from('items').update(row).eq('id', form.id) : sb.from('items').insert({ ...row, company_id: co.id }));
    toast('Item saved');
    setForm(again ? { ...BLANK, grp: form.grp, unit: form.unit } : null);
    reload();
  }
  function download() {
    const text = [COLS, ...items.map(i => COLS.map(k => i[k]))].map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = 'items.csv';
    a.click();
  }
  async function upload(e) {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';
    const [head, ...lines] = parse(text);
    const keys = head.map(h => h.replace('\uFEFF', '').toLowerCase());
    if (!keys.includes('name')) return toast('The file needs a "name" column', true);
    const rows = lines.map(l => clean(Object.fromEntries(keys.map((k, i) => [k, l[i]])))).filter(r => r.name);
    if (rows.some(r => COLS.some(k => Number.isNaN(r[k])))) return toast('Check the numbers in your file', true);
    await run(sb.from('items').insert(rows.map(r => ({ ...r, company_id: co.id }))));
    toast(rows.length + ' items imported');
    reload();
  }

  if (form) {
    const field = (k, label, props) => <label>{label}<input value={form[k] ?? ''} onChange={e => setForm({ ...form, [k]: e.target.value })} {...props} /></label>;
    const qty = { type: 'number', min: 0, step: '0.001' }, rs = { type: 'number', min: 0, step: '0.01' };
    const markup = form.buy_price > 0 && form.sell_price > 0 ? r2((form.sell_price - form.buy_price) / form.buy_price * 100) : null;
    return <form className="panel form" onSubmit={save}>
      <h4>{form.id ? 'Edit item' : 'New item'}</h4>
      {field('name', 'Item name', { required: true, autoFocus: true })}
      {field('sku', 'SKU / item code')}
      {field('barcode', 'Barcode (scan here)', { onKeyDown: e => e.key === 'Enter' && e.preventDefault() })}
      {field('grp', 'Stock group', { list: 'groups' })}
      {field('unit', 'Unit', { list: 'units', required: true })}
      {field('note', 'Description')}
      <h4>Pricing {markup !== null && <small>markup {markup}%</small>}</h4>
      {field('buy_price', 'Purchase price', rs)}
      {field('sell_price', 'Selling price', rs)}
      <h4>Stock <small>opening value {money(form.open_qty * form.open_rate)}</small></h4>
      {field('open_qty', 'Opening quantity', qty)}
      {field('open_rate', 'Opening rate', rs)}
      {field('reorder_level', 'Reorder when at or below', qty)}
      <datalist id="groups">{groups.map(g => <option key={g} value={g} />)}</datalist>
      <datalist id="units">{UNITS.map(u => <option key={u} value={u} />)}</datalist>
      <div className="row">
        <button className="go">Save item</button>
        {!form.id && <button value="more">Save and add another</button>}
        <button type="button" onClick={() => setForm(null)}>Cancel</button>
      </div>
    </form>;
  }

  if (past) {
    let bal = +past.open_qty;
    const rows = [['', 'Opening', '', '', String(bal)]];
    vouchers.forEach(v => v.stock_moves.filter(m => m.item_id === past.id).forEach(m => {
      bal = +(bal + +m.qty).toFixed(3);
      rows.push([v.date, v.type + ' ' + v.number, m.qty > 0 ? String(+m.qty) : '', m.qty < 0 ? String(-m.qty) : '', String(bal)]);
    }));
    return <><div className="row"><button onClick={() => setPast(null)}>Back</button><h3>{past.name}: stock history</h3></div>
      <Table head={['Date', 'Voucher', 'In', 'Out', 'Balance']} rows={rows} /></>;
  }

  const shown = items.filter(i => (!grp || i.grp === grp) && [i.name, i.sku, i.barcode].join(' ').toLowerCase().includes(q.toLowerCase()));
  return <>
    <div className="row">
      <button className="go" onClick={() => setForm(BLANK)}>New item</button>
      <input type="search" placeholder="Search name, SKU or barcode" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Stock group" value={grp} onChange={e => setGrp(e.target.value)}><option value="">All groups</option>{groups.map(g => <option key={g}>{g}</option>)}</select>
      <button onClick={download}>Export CSV</button>
      <label>Import CSV <input type="file" accept=".csv" onChange={upload} /></label>
    </div>
    <Table head={['Item', 'Group', 'In stock', 'Status', 'Selling price', '']} empty="No items yet. Press New item, or import a CSV." rows={shown.map(i => {
      const n = stockQty(i, vouchers), [tone, label] = status(i, n);
      return [<><b>{i.name}</b> <small>{i.sku}</small></>, i.grp || '', n + ' ' + i.unit, <span className={'badge ' + tone}>{label}</span>, +i.sell_price,
        <span className="row">
          <button onClick={() => setPast(i)}>History</button>
          <button data-k="Enter" onClick={() => setForm(i)}>Edit</button>
          <button data-k="Alt+2" onClick={() => setForm({ ...i, id: undefined, name: i.name + ' copy', sku: '', barcode: '', open_qty: '' })}>Copy</button>
          <button data-k="Alt+D" className="danger" onClick={() => remove('items', i.id)}>Delete</button>
        </span>];
    })} />
  </>;
}
