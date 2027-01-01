'use client';
import { useState } from 'react';
import { money } from '../lib/reports';

export function Pick({ value, set, list, label }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(-1);
  const name = list.find(x => x.id === value)?.name;
  const shown = list.filter(x => [x.name, x.sku].join(' ').toLowerCase().includes(q.toLowerCase()));
  const show = () => { if (!open) { setQ(''); setAt(-1); setOpen(true); } };
  const choose = id => { set(id); setOpen(false); };
  function key(e) {
    if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); show(); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      if (shown.length) setAt((Math.max(at, step > 0 ? -1 : 0) + step + shown.length) % shown.length);
    } else if (e.key === 'Enter') { if (shown[at]) set(shown[at].id); setOpen(false); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  }
  const option = (id, content, on) => <button key={id || 'clear'} type="button" tabIndex={-1} className={on ? 'on' : ''} ref={on ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined} onMouseDown={e => e.preventDefault()} onClick={() => choose(id)}>{content}</button>;
  return <div className="pick">
    <input role="combobox" aria-expanded={open} aria-label={label} autoComplete="off" placeholder={name || label} value={open ? q : name || ''}
      onFocus={show} onClick={show} onBlur={() => setOpen(false)} onKeyDown={key} onChange={e => { setQ(e.target.value); setAt(0); setOpen(true); }} />
    {open && <div className="drop" onMouseDown={e => e.preventDefault()}>
      {value && option('', 'Clear selection')}
      {shown.map((x, i) => option(x.id, <><span>{x.name}</span><em>{x.sku || x.grp}</em></>, i === at))}
      {!shown.length && <em>No match found</em>}
    </div>}
  </div>;
}

export function Trend({ vouchers }) {
  const rows = [...Array(6)].map((_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    const month = d.toLocaleDateString('en-CA').slice(0, 7);
    const total = type => vouchers.filter(v => v.type === type && v.date.startsWith(month)).reduce((s, v) => s + v.entries.reduce((a, e) => a + Math.max(+e.amount, 0), 0), 0);
    return { month, label: d.toLocaleString('en-IN', { month: 'short' }), sales: total('Sales'), buys: total('Purchase') };
  });
  const max = Math.max(1, ...rows.flatMap(r => [r.sales, r.buys]));
  const bar = (kind, n, title) => <i className={kind} style={{ height: n / max * 100 + '%' }} title={title + ' ' + money(n)} />;
  return <div className="panel">
    <div className="legend"><b>Last 6 months</b><span className="sales">Sales</span><span className="buys">Purchases</span></div>
    <div className="trend">{rows.map(r => <div key={r.month}><div>{bar('sales', r.sales, 'Sales')}{bar('buys', r.buys, 'Purchases')}</div>{r.label}</div>)}</div>
  </div>;
}
