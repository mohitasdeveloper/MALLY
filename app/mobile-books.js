'use client';
import { useEffect, useState } from 'react';
import { sb, run, toast } from '../lib/supabase';
import { money, report } from '../lib/reports';
import { loadBooks } from '../lib/load';
import { Voucher, Masters, Table } from './books';
import { Invoice, backup } from './extras';
import { LowStock } from './inventory';
import { CompanyForm } from './tally';
import { Trend } from './ui';

const TYPES = ['Sales', 'Purchase', 'Receipt', 'Payment', 'Contra', 'Journal', 'Credit Note', 'Debit Note', 'Stock Journal'];
const REPORTS = ['Profit & Loss', 'Balance Sheet', 'Trial Balance', 'Stock Summary', 'Ledger', 'Register'];
const TABS = [['Home', '⌂'], ['Day Book', '☰'], ['New', '＋'], ['Reports', '▤'], ['More', '⋯']];
const today = () => new Date().toLocaleDateString('en-CA');

export default function Mobile({ co, shut, altered }) {
  const [data, setData] = useState(null);
  const [screen, setScreen] = useState({ tab: 'Home' });
  const [pick, setPick] = useState(null);
  const [q, setQ] = useState('');
  const [name, setName] = useState('Profit & Loss');
  const [from, setFrom] = useState('');
  const [upto, setUpto] = useState(today());
  const [lid, setLid] = useState('');
  const [vt, setVt] = useState('Sales');
  const reload = async () => setData(await loadBooks(co.id));
  useEffect(() => {
    reload();
    const back = e => { setPick(null); setScreen(e.state?.mally || { tab: 'Home' }); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  if (!data) return <main aria-busy="true"><div className="skeleton" /><div className="skeleton tall" /></main>;

  const go = (tab, more) => { const next = { tab, ...more }; history.pushState({ mally: next }, ''); setPick(null); setScreen(next); window.scrollTo(0, 0); };
  const remove = async (table, id) => { if (confirm('Delete this permanently?')) { await run(sb.from(table).delete().eq('id', id)); setPick(null); toast('Deleted'); reload(); } };
  const names = Object.fromEntries([...data.ledgers, ...data.items].map(x => [x.id, x.name]));
  const title = v => (v.entries.length ? v.entries.map(e => names[e.ledger_id]) : v.stock_moves.filter(m => m.qty > 0).map(m => names[m.item_id])).join(', ');
  const cards = list => list.length ? list.map(v => <button key={v.id} className="mcard" onClick={() => setPick(v)}>
    <span><b>{title(v)}</b><em>{v.type} {v.number}, {v.date}</em></span>
    <strong>{money(v.entries.reduce((s, e) => s + Math.max(+e.amount, 0), 0))}</strong>
  </button>) : <p className="panel">No vouchers found. Tap New to record one.</p>;

  const { tab, type, edit, v } = screen;
  const ranged = ['Profit & Loss', 'Ledger', 'Register'].includes(name);
  const since = ranged && (name !== 'Profit & Loss' || from > co.fy_start) ? from : '';
  return <>
    {tab === 'Invoice' ? <Invoice co={co} data={data} v={v} close={() => history.back()} /> : <main>
      {tab === 'Home' && <>
        <div className="cards">{Object.entries(report('Summary', data, today())).map(([k, n]) => <div key={k}>{k}<strong>{money(n)}</strong></div>)}</div>
        <div className="quick">{TYPES.slice(0, 4).map(t => <button key={t} className="go" onClick={() => go('Voucher', { type: t })}>＋ {t}</button>)}</div>
        <LowStock data={data} />
        <Trend vouchers={data.vouchers} />
        <h3>Recent</h3>
        {cards(data.vouchers.slice(-10).reverse())}
      </>}
      {tab === 'Day Book' && <>
        <div className="row"><input type="search" placeholder="Search vouchers" value={q} onChange={e => setQ(e.target.value)} /></div>
        {cards(data.vouchers.filter(x => [x.date, x.type, x.number, title(x), x.narration].join(' ').toLowerCase().includes(q.toLowerCase())).reverse())}
      </>}
      {tab === 'New' && <><h2>New voucher</h2><div className="quick">{TYPES.map(t => <button key={t} onClick={() => go('Voucher', { type: t })}>{t}</button>)}</div></>}
      {tab === 'Voucher' && <>
        <button onClick={() => history.back()}>← Back</button>
        <Voucher key={edit?.id || type} type={type} co={co} data={data} edit={edit || null} done={async () => { await reload(); if (edit) history.back(); }} />
      </>}
      {tab === 'Reports' && <>
        <div className="chips np">{REPORTS.map(n => <button key={n} className={name === n ? 'on' : ''} onClick={() => setName(n)}>{n}</button>)}</div>
        <div className="row np">
          {ranged && <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>}
          <label>To <input type="date" value={upto} onChange={e => setUpto(e.target.value)} /></label>
          {name === 'Ledger' && <select aria-label="Ledger" value={lid} onChange={e => setLid(e.target.value)}><option value="">Choose ledger</option>{data.ledgers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          {name === 'Register' && <select aria-label="Voucher type" value={vt} onChange={e => setVt(e.target.value)}>{TYPES.slice(0, -1).map(t => <option key={t}>{t}</option>)}</select>}
          <button onClick={() => window.print()}>Print / save PDF</button>
        </div>
        <h3>{name}, {ranged && from ? from + ' to ' : 'as on '}{upto}</h3>
        <Table {...report(name, data, upto, name === 'Register' ? vt : lid, since)} />
      </>}
      {tab === 'More' && <div className="menu">
        <button onClick={() => go('Masters')}>Items, ledgers and godowns</button>
        <button onClick={() => go('Company')}>Company details</button>
        <button onClick={() => backup(co, data)}>Backup to Excel</button>
        <button onClick={shut}>Change company</button>
        <button onClick={() => { location.href = '/'; }}>Desktop view</button>
        <button onClick={() => sb.auth.signOut()}>Sign out</button>
      </div>}
      {tab === 'Masters' && <Masters co={co} data={data} reload={reload} remove={remove} />}
      {tab === 'Company' && <CompanyForm co={co} done={c => { altered(c); history.back(); }} cancel={() => history.back()} />}
    </main>}
    {tab !== 'Voucher' && tab !== 'Invoice' && <nav className="tabs np">{TABS.map(([t, icon]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => go(t)}><span aria-hidden="true">{icon}</span>{t}</button>)}</nav>}
    {pick && <div className="modal np" onClick={() => setPick(null)}><div className="panel menu" onClick={e => e.stopPropagation()}>
      <b>{pick.type} {pick.number}: {title(pick)}</b>
      {pick.type === 'Sales' && <button className="go" onClick={() => go('Invoice', { v: pick })}>Invoice</button>}
      <button onClick={() => go('Voucher', { type: pick.type, edit: pick })}>Edit</button>
      <button onClick={() => go('Voucher', { type: pick.type, edit: { ...pick, id: undefined, date: today() } })}>Copy</button>
      <button className="danger" onClick={() => remove('vouchers', pick.id)}>Delete</button>
      <button onClick={() => setPick(null)}>Close</button>
    </div></div>}
  </>;
}
