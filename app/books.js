'use client';
import { useEffect, useRef, useState } from 'react';
import { sb, run, toast } from '../lib/supabase';
import { GROUPS, money, r2, report } from '../lib/reports';
import Items, { LowStock } from './inventory';
import { Invoice, backup } from './extras';
import { CompanyForm, GoTo, QuickLedger } from './tally';
import { Pick, Trend } from './ui';

const TYPES = { Sales: 'F8', Purchase: 'F9', Receipt: 'F6', Payment: 'F5', Contra: 'F4', Journal: 'F7', 'Credit Note': 'Alt+F6', 'Debit Note': 'Alt+F5', 'Stock Journal': 'Alt+F7' };
const TRADE = ['Sales', 'Purchase', 'Credit Note', 'Debit Note'];
const today = () => new Date().toLocaleDateString('en-CA');
export const Table = ({ head, rows, empty = 'Nothing to show yet.' }) => !rows.length ? <p className="panel">{empty}</p> : <div className="scroll"><table><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
  <tbody>{rows.map((r, i) => <tr key={i} tabIndex={0}>{r.map((c, j) => <td key={j} data-label={head[j]} className={typeof c === 'number' ? 'n' : ''}>{typeof c === 'number' ? money(c) : c}</td>)}</tr>)}</tbody></table></div>;

export default function Books({ co, shut, altered }) {
  const [go, setGo] = useState(false);
  const [quick, setQuick] = useState(false);
  const keys = useRef();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('Gateway');
  const [type, setType] = useState('Sales');
  const [edit, setEdit] = useState(null);
  const [name, setName] = useState('Trial Balance');
  const [upto, setUpto] = useState(today());
  const [lid, setLid] = useState('');
  const [from, setFrom] = useState('');
  const [vt, setVt] = useState('Sales');
  const [bill, setBill] = useState(null);
  const [q, setQ] = useState('');

  async function all(table, cols, sort) {
    let out = [];
    for (let i = 0; ; i += 1000) {
      const d = await run(sb.from(table).select(cols).eq('company_id', co.id).order(sort).order('id').range(i, i + 999));
      out = out.concat(d);
      if (d.length < 1000) return out;
    }
  }
  async function reload() {
    const [ledgers, items, godowns, vouchers] = await Promise.all([all('ledgers', '*', 'name'), all('items', '*', 'name'), all('godowns', '*', 'name'), all('vouchers', '*, entries(*), stock_moves(*)', 'date')]);
    setData({ ledgers, items, godowns, vouchers });
  }
  const enter = t => { setEdit(null); setType(t); setBill(null); setTab('New voucher'); };
  useEffect(() => { reload(); }, []);
  useEffect(() => { const h = e => keys.current?.(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  if (!data) return <main aria-busy="true"><div className="skeleton" /><div className="skeleton tall" /></main>;

  const remove = async (table, id) => { if (confirm('Delete this permanently?')) { await run(sb.from(table).delete().eq('id', id)); toast('Deleted'); reload(); } };
  const open = v => { setEdit(v); setType(v.type); setTab('New voucher'); };
  const names = Object.fromEntries([...data.ledgers, ...data.items].map(x => [x.id, x.name]));
  const about = v => (v.entries.length ? v.entries.map(e => (e.amount > 0 ? 'Dr ' : 'Cr ') + names[e.ledger_id]) : v.stock_moves.filter(m => m.qty > 0).map(m => names[m.item_id] + ' × ' + +m.qty)).join(', ') + (v.narration ? ' (' + v.narration + ')' : '');
  const dayRows = list => list.map(v => [v.date, v.type + ' ' + v.number, about(v), v.entries.reduce((s, e) => s + Math.max(+e.amount, 0), 0),
    <span className="row">{v.type === 'Sales' && <button data-k="Alt+P" onClick={() => setBill(v)}>Invoice</button>}<button data-k="Enter" onClick={() => open(v)}>Edit</button><button data-k="Alt+2" onClick={() => open({ ...v, id: undefined, date: today() })}>Copy</button><button data-k="Alt+D" className="danger" onClick={() => remove('vouchers', v.id)}>Delete</button></span>]);
  const head = ['Date', 'Voucher', 'Particulars', 'Amount', ''];

  const view = t => { setEdit(null); setBill(null); setTab(t); };
  const rep = n => { view('Reports'); setName(n); };
  const menu = [['Vouchers', 'V', () => enter(type)], ['Day Book', 'K', () => view('Day Book')], ['Create masters', 'C', () => view('Masters')], ['Balance Sheet', 'B', () => rep('Balance Sheet')], ['Profit & Loss', 'P', () => rep('Profit & Loss')], ['Stock Summary', 'S', () => rep('Stock Summary')], ['Trial Balance', 'T', () => rep('Trial Balance')], ['Ledger', 'L', () => rep('Ledger')], ['Registers', 'R', () => rep('Register')], ['Alter company', 'Alt+K', () => view('Company')]];
  const vouchers = Object.entries(TYPES).map(([t, k]) => [t, k, () => enter(t)]);
  const focusDate = () => document.querySelector('main input[type=date]')?.focus();
  const bar = [['Date', 'F2', focusDate], ['Company', 'F3', shut], ...vouchers, ['Go To', 'Alt+G', () => setGo(true)], ['New ledger', 'Alt+C', () => setQuick(true)], ['Export Excel', 'Alt+E', () => backup(co, data)]];
  keys.current = e => {
    const t = e.target, typing = /INPUT|SELECT|TEXTAREA/.test(t.tagName), row = t.closest?.('tr');
    const k = (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + e.code.replace(/^(Key|Digit|Numpad)/, '');
    const hit = fn => { e.preventDefault(); fn(); };
    if (k === 'Escape') return hit(() => { if (go) setGo(false); else if (quick) setQuick(false); else if (bill) setBill(null); else if (tab !== 'New voucher' || confirm('Quit without saving?')) view('Gateway'); });
    if ((k === 'ArrowUp' || k === 'ArrowDown') && t.tagName !== 'SELECT' && t.type !== 'number' && t.type !== 'date') {
      const box = t.closest?.('.menu, tbody');
      const all = box ? [...box.querySelectorAll(box.tagName === 'TBODY' ? 'tr' : 'input,button')] : [];
      if (all.length) return hit(() => all[(all.indexOf(box.tagName === 'TBODY' ? row : t) + (k === 'ArrowUp' ? -1 : 1) + all.length) % all.length].focus());
      const first = document.querySelector('.menu button, tbody tr[tabindex]');
      if (t === document.body && first) return hit(() => first.focus());
    }
    const action = row?.querySelector(`[data-k="${k === 'Ctrl+Enter' ? 'Enter' : k}"]`);
    if (action && !(t.tagName === 'BUTTON' && k === 'Enter')) return hit(() => action.click());
    const voucher = vouchers.find(x => x[1] === k);
    if (voucher) return hit(voucher[2]);
    if (k === 'F2' || k === 'Alt+F2') return hit(focusDate);
    if (k === 'F3') return hit(shut);
    if (k === 'F10') return hit(() => enter(type));
    if (k === 'Alt+G' || k === 'Ctrl+G') return hit(() => setGo(true));
    if (k === 'Alt+K') return hit(() => view('Company'));
    if (k === 'Alt+C') return hit(() => setQuick(true));
    if (k === 'Alt+E') return hit(() => backup(co, data));
    if (k === 'Alt+P') return hit(() => window.print());
    if (k === 'Ctrl+A') return hit(() => document.querySelector(quick ? '.modal .go' : 'main .go')?.click());
    if (!typing && tab === 'Gateway' && !go && !quick) { const m = menu.find(x => x[1] === k); if (m) return hit(m[2]); }
    if ((k === 'Enter' && typing && !e.defaultPrevented) || (k === 'Backspace' && t.tagName === 'INPUT' && !t.value)) {
      const list = [...(t.closest('form, main') || document).querySelectorAll('input:not([type=file]),select,button.go')].filter(x => !x.disabled);
      const next = list[list.indexOf(t) + (k === 'Enter' ? 1 : -1)];
      if (next) hit(() => next.focus());
    }
  };
  if (bill) return <Invoice co={co} data={data} v={bill} close={() => setBill(null)} />;
  const ranged = ['Profit & Loss', 'Ledger', 'Register'].includes(name);
  const since = ranged && (name !== 'Profit & Loss' || from > co.fy_start) ? from : '';
  return <div className="shell">
    <nav className="side">{['Gateway', 'New voucher', 'Day Book', 'Masters', 'Reports'].map(t => <button key={t} data-icon={{ Gateway: '⌂', 'New voucher': '＋', 'Day Book': '☰', Masters: '▦', Reports: '▤' }[t]} className={tab === t ? 'on' : ''} onClick={() => { setEdit(null); setTab(t); }}>{t}</button>)}<button onClick={() => backup(co, data)}>Backup to Excel</button></nav>
    <main>
      {tab === 'Gateway' && <>
        <div className="gate"><div><h2>Dashboard</h2>
        <div className="cards">{Object.entries(report('Summary', data, today())).map(([k, v]) => <div key={k}>{k}<strong>{money(v)}</strong></div>)}</div>
        <LowStock data={data} />
        <Trend vouchers={data.vouchers} />
        <div className="row">{['Sales', 'Purchase', 'Receipt', 'Payment'].map(t => <button key={t} onClick={() => enter(t)}>New {t.toLowerCase()} <small>{TYPES[t]}</small></button>)}</div>
        <h3>Recent vouchers</h3>
        <Table head={head} rows={dayRows(data.vouchers.slice(-8).reverse())} empty="No vouchers yet. Add ledgers and items in Masters, then press F8 to record a sale." /></div>
        <div className="panel menu"><b>Gateway of Mally</b>{menu.map(([l, k, fn]) => <button key={l} onClick={fn}>{l}<kbd>{k}</kbd></button>)}</div></div>
      </>}
      {tab === 'New voucher' && <>
        <div className="row">{Object.entries(TYPES).map(([t, k]) => <button key={t} className={type === t ? 'on' : ''} onClick={() => enter(t)}>{t} <small>{k}</small></button>)}</div>
        <Voucher key={edit?.id || type} type={type} co={co} data={data} edit={edit} done={async () => { await reload(); if (edit) { setEdit(null); setTab('Day Book'); } }} />
      </>}
      {tab === 'Day Book' && <>
        <h2>Day Book</h2>
        <div className="row"><input type="search" placeholder="Search date, party, type or narration" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1 }} /></div>
        <Table head={head} rows={dayRows(data.vouchers.filter(v => [v.date, v.type, v.number, about(v)].join(' ').toLowerCase().includes(q.toLowerCase())).reverse())} />
      </>}
      {tab === 'Company' && <CompanyForm co={co} done={c => { altered(c); setTab('Gateway'); }} cancel={() => setTab('Gateway')} />}
      {tab === 'Masters' && <Masters co={co} data={data} reload={reload} remove={remove} />}
      {tab === 'Reports' && <>
        <div className="row np">{['Trial Balance', 'Profit & Loss', 'Balance Sheet', 'Stock Summary', 'Ledger', 'Register'].map(n => <button key={n} className={name === n ? 'on' : ''} onClick={() => setName(n)}>{n}</button>)}</div>
        <div className="row np">
          {ranged && <>
            <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
            <button onClick={() => { setFrom(today().slice(0, 8) + '01'); setUpto(today()); }}>This month</button>
            <button onClick={() => { setFrom(''); setUpto(today()); }}>From start</button>
          </>}
          <label>To <input type="date" value={upto} onChange={e => setUpto(e.target.value)} /></label>
          {name === 'Ledger' && <Pick value={lid} set={setLid} list={data.ledgers} label="Choose ledger" />}
          {name === 'Register' && <select aria-label="Voucher type" value={vt} onChange={e => setVt(e.target.value)}>{Object.keys(TYPES).filter(t => t !== 'Stock Journal').map(t => <option key={t}>{t}</option>)}</select>}
          <button onClick={() => window.print()}>Print / save PDF</button>
        </div>
        <h3>{name === 'Register' ? vt + ' register' : name}, {co.name}, {ranged && from ? from + ' to ' : 'as on '}{upto}</h3>
        <Table {...report(name, data, upto, name === 'Register' ? vt : lid, since)} />
      </>}
    </main>
    <aside className="bar np">{bar.map(([l, k, fn]) => <button key={l} onClick={fn}>{l}<kbd>{k}</kbd></button>)}</aside>
    {go && <GoTo options={[...menu, ...vouchers]} close={() => setGo(false)} />}
    {quick && <QuickLedger co={co} reload={reload} close={() => setQuick(false)} />}
  </div>;
}

export function Masters({ co, data, reload, remove }) {
  const [kind, setKind] = useState('ledgers');
  const [edit, setEdit] = useState(null);
  const d = edit || {};
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    let x = Object.fromEntries(new FormData(form));
    if (kind === 'ledgers') { const { side, ...rest } = x; x = { ...rest, opening: side === 'Cr' ? -rest.opening : +rest.opening }; }
    await run(edit ? sb.from(kind).update(x).eq('id', edit.id) : sb.from(kind).insert({ ...x, company_id: co.id }));
    form.reset(); setEdit(null); toast('Saved'); reload();
  }
  const actions = x => <span className="row"><button data-k="Enter" onClick={() => setEdit(x)}>Edit</button><button data-k="Alt+D" className="danger" onClick={() => remove(kind, x.id)}>Delete</button></span>;
  const views = {
    ledgers: ['Ledgers', ['Name', 'Group', 'Opening', ''], x => [x.name, x.grp, money(Math.abs(x.opening)) + (x.opening < 0 ? ' Cr' : ' Dr'), actions(x)]],
    items: ['Stock items'],
    godowns: ['Godowns', ['Godown', ''], x => [x.name, actions(x)]]
  };
  return <>
    <div className="row">{Object.entries(views).map(([k, v]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setEdit(null); }}>{v[0]}</button>)}</div>
    {kind === 'items' ? <Items co={co} data={data} reload={reload} remove={remove} Table={Table} /> : <>
    <form key={kind + (edit?.id || '')} className="row panel" onSubmit={save}>
      <input name="name" placeholder="Name" defaultValue={d.name} required />
      {kind === 'ledgers' && <>
        <select name="grp" defaultValue={d.grp}>{Object.keys(GROUPS).map(g => <option key={g}>{g}</option>)}</select>
        <label>Opening <input name="opening" type="number" min="0" step="0.01" defaultValue={Math.abs(d.opening || 0)} required /></label>
        <select name="side" defaultValue={d.opening < 0 ? 'Cr' : 'Dr'}><option>Dr</option><option>Cr</option></select>
        <input name="address" placeholder="Address (for invoices)" defaultValue={d.address || ''} />
        <input name="phone" placeholder="Phone" defaultValue={d.phone || ''} />
      </>}
      <button className="go">{edit ? 'Save changes' : 'Create'}</button>
      {edit && <button type="button" onClick={() => setEdit(null)}>Cancel</button>}
    </form>
    <Table head={views[kind][1]} rows={data[kind].map(views[kind][2])} />
    </>}
  </>;
}

export function Voucher({ type, co, data, edit, done }) {
  const { ledgers, items, godowns, vouchers } = data;
  const trade = TRADE.includes(type), transfer = type === 'Stock Journal';
  const s = type === 'Sales' || type === 'Debit Note' ? 1 : -1; // party side: 1 = debit
  const customer = type === 'Sales' || type === 'Credit Note';
  const cash = ['Cash-in-Hand', 'Bank Accounts'];
  const accounts = ledgers.filter(l => l.grp === (customer ? 'Sales Accounts' : 'Purchase Accounts'));
  const parties = ledgers.filter(l => [...cash, customer ? 'Sundry Debtors' : 'Sundry Creditors'].includes(l.grp));
  const allowed = type === 'Contra' ? ledgers.filter(l => cash.includes(l.grp)) : ledgers;
  const blank = () => ({ id: '', g: '', qty: '', rate: '', dr: '', cr: '' });
  const start = () => {
    if (!edit) return trade || transfer ? [blank()] : [blank(), blank()];
    if (trade) return edit.stock_moves.map(m => ({ ...blank(), id: m.item_id, g: m.godown_id || '', qty: Math.abs(m.qty), rate: +m.rate }));
    if (transfer) return edit.stock_moves.filter(m => m.qty > 0).map(m => ({ ...blank(), id: m.item_id, qty: +m.qty }));
    return edit.entries.map(e => ({ ...blank(), id: e.ledger_id, dr: e.amount > 0 ? +e.amount : '', cr: e.amount < 0 ? -e.amount : '' }));
  };
  const [rows, setRows] = useState(start);
  const [date, setDate] = useState(edit?.date || today());
  const [party, setParty] = useState(edit?.entries.find(e => e.amount * s > 0)?.ledger_id || '');
  const [account, setAccount] = useState(edit?.entries.find(e => e.amount * s < 0)?.ledger_id || accounts[0]?.id || '');
  const [from, setFrom] = useState(edit?.stock_moves.find(m => m.qty < 0)?.godown_id || '');
  const [to, setTo] = useState(edit?.stock_moves.find(m => m.qty > 0)?.godown_id || '');
  const [narr, setNarr] = useState(edit?.narration || '');
  const [busy, setBusy] = useState(false);
  const price = id => { const it = items.find(x => x.id === id); return +(customer ? it?.sell_price : it?.buy_price) || ''; };
  const set = (i, k, v) => setRows(rows.map((r, j) => j !== i ? r : k === 'id' && trade ? { ...r, id: v, rate: price(v) } : { ...r, [k]: v }));
  const scan = e => {
    if (e.key !== 'Enter') return;
    const code = e.target.value.trim().toLowerCase();
    if (!code) return;
    e.preventDefault();
    const it = items.find(x => [x.sku, x.barcode, x.name].some(v => v?.toLowerCase() === code));
    if (!it) return toast('No item with that code', true);
    const at = rows.findIndex(r => r.id === it.id);
    if (at >= 0) set(at, 'qty', (+rows[at].qty || 0) + 1);
    else setRows([...rows.filter(r => r.id), { ...blank(), id: it.id, qty: 1, rate: price(it.id) }]);
    e.target.value = '';
  };
  const total = k => r2(rows.reduce((a, r) => a + (+r[k] || 0), 0));
  const invoice = r2(rows.reduce((a, r) => a + (r.id ? r2(r.qty * r.rate) : 0), 0));
  const diff = r2(total('dr') - total('cr'));
  const used = rows.filter(r => r.id && +r.qty > 0);
  const ready = trade ? party && account && used.length && invoice > 0 : transfer ? from !== to && used.length : diff === 0 && total('dr') > 0 && rows.every(r => r.id || !(+r.dr || +r.cr));
  const onHand = (item, g) => (g ? 0 : +items.find(x => x.id === item).open_qty) + vouchers.filter(v => v.id !== edit?.id).reduce((a, v) => a + v.stock_moves.reduce((b, m) => b + (m.item_id === item && (m.godown_id || '') === g ? +m.qty : 0), 0), 0);
  const num = (i, k, label) => <input type="number" min="0" step={k === 'qty' ? '0.001' : '0.01'} placeholder={label} aria-label={label} value={rows[i][k]} onChange={e => set(i, k, e.target.value)} />;

  async function save() {
    if (!ready || busy) return;
    let lines = [], stock = [];
    if (trade) {
      lines = [{ ledger_id: party, amount: s * invoice }, { ledger_id: account, amount: -s * invoice }];
      stock = used.map(r => ({ item_id: r.id, godown_id: r.g || null, qty: -s * r.qty, rate: +r.rate || 0 }));
    } else if (transfer) {
      stock = used.flatMap(r => [{ item_id: r.id, godown_id: from || null, qty: -r.qty, rate: 0 }, { item_id: r.id, godown_id: to || null, qty: +r.qty, rate: 0 }]);
    } else lines = rows.filter(r => +r.dr || +r.cr).map(r => ({ ledger_id: r.id, amount: r2((+r.dr || 0) - (+r.cr || 0)) }));
    const out = {};
    stock.forEach(m => { const k = m.item_id + '|' + (m.godown_id || ''); out[k] = (out[k] || 0) + m.qty; });
    const low = Object.entries(out).filter(([k, n]) => n < 0 && onHand(...k.split('|')) + n < -0.0005).map(([k]) => items.find(x => x.id === k.split('|')[0]).name);
    if (low.length && !confirm('Stock will go negative for ' + low.join(', ') + '. Save anyway?')) return;
    setBusy(true);
    try {
      await run(sb.rpc('post_voucher', { c: co.id, vid: edit?.id || null, vtype: type, vdate: date, narr, lines, stock }));
      toast(type + ' voucher saved');
      if (!edit) { setRows(start()); setNarr(''); }
      await done();
    } finally { setBusy(false); }
  }

  return <div className="panel" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } }}>
    <div className="row"><h3>{edit?.id ? 'Edit ' + type + ' ' + edit.number : 'New ' + type.toLowerCase()}</h3><input type="date" aria-label="Voucher date" value={date} min={co.fy_start} onChange={e => setDate(e.target.value)} /></div>
    {trade && <div className="line"><Pick value={party} set={setParty} list={parties} label={customer ? 'Customer or cash' : 'Supplier or cash'} /><Pick value={account} set={setAccount} list={accounts} label="Account ledger" /></div>}
    {transfer && <div className="line">From <Pick value={from} set={setFrom} list={godowns} label="Main godown" /> to <Pick value={to} set={setTo} list={godowns} label="Main godown" /></div>}
    {trade && <div className="line"><input placeholder="Scan or type SKU / barcode, then press Enter" onKeyDown={scan} /></div>}
    {rows.map((r, i) => <div className="line" key={i}>
      <Pick value={r.id} set={v => set(i, 'id', v)} list={trade || transfer ? items : allowed} label={trade || transfer ? 'Item' : 'Ledger'} />
      {trade && <><Pick value={r.g} set={v => set(i, 'g', v)} list={godowns} label="Main godown" />{num(i, 'qty', 'Qty')}{num(i, 'rate', 'Rate')}<b>{money(r.qty * r.rate)}</b></>}
      {(trade || transfer) && r.id && <small>{+onHand(r.id, trade ? r.g : from).toFixed(3)} in stock</small>}
      {transfer && num(i, 'qty', 'Qty')}
      {!trade && !transfer && <>{num(i, 'dr', 'Debit')}{num(i, 'cr', 'Credit')}</>}
      <button aria-label="Remove line" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
    </div>)}
    <button onClick={() => setRows([...rows, { ...blank(), cr: diff > 0 ? diff : '', dr: diff < 0 ? -diff : '' }])}>Add line</button>
    {!transfer && <h3>{trade ? 'Total ' + money(invoice) : 'Debit ' + money(total('dr')) + ', credit ' + money(total('cr')) + (diff ? ', difference ' + money(Math.abs(diff)) : '')}</h3>}
    <div className="line savebar">
      <input placeholder="Narration" value={narr} onChange={e => setNarr(e.target.value)} />
      <button className="go" disabled={!ready || busy} onClick={save}>{edit?.id ? 'Save changes' : 'Save voucher'} <small>Ctrl+A</small></button>
    </div>
  </div>;
}
