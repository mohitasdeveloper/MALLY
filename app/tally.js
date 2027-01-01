'use client';
import { useState } from 'react';
import { sb, run, toast } from '../lib/supabase';
import { GROUPS } from '../lib/reports';

const FIELDS = [['name', 'Company name'], ['address', 'Address'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN code'], ['phone', 'Phone'], ['email', 'Email'], ['website', 'Website'], ['pan', 'PAN'], ['bank', 'Bank name'], ['account_no', 'Account number'], ['ifsc', 'IFSC'], ['upi', 'UPI ID'], ['terms', 'Invoice terms']];

export function CompanyForm({ co, done, cancel }) {
  const [f, setF] = useState(co || { fy_start: '2026-04-01' });
  const input = (k, label, props) => <label key={k}>{label}<input value={f[k] || ''} onChange={e => setF({ ...f, [k]: e.target.value })} {...props} /></label>;
  async function save(e) {
    e.preventDefault();
    const row = Object.fromEntries([...FIELDS.map(x => x[0]), 'logo', 'fy_start'].map(k => [k, f[k] || null]));
    const saved = await run(co ? sb.from('companies').update(row).eq('id', co.id).select().single() : sb.from('companies').insert(row).select().single());
    toast('Company saved');
    done(saved);
  }
  function logo(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 200000) return toast('Logo must be under 200 KB', true);
    const reader = new FileReader();
    reader.onload = () => setF(x => ({ ...x, logo: reader.result }));
    reader.readAsDataURL(file);
  }
  return <form className="panel form" onSubmit={save}>
    <h4>{co ? 'Alter company' : 'Create company'}</h4>
    {FIELDS.map(([k, label]) => input(k, label, { required: k === 'name', type: k === 'email' ? 'email' : 'text' }))}
    {input('fy_start', 'Books from', { type: 'date', required: true })}
    <label>Logo (under 200 KB)<input type="file" accept="image/*" onChange={logo} /></label>
    {f.logo && <div><img className="logo" src={f.logo} alt="Company logo" /> <button type="button" onClick={() => setF({ ...f, logo: null })}>Remove</button></div>}
    <div className="row"><button className="go">Save company</button><button type="button" onClick={cancel}>Cancel</button></div>
  </form>;
}

export function GoTo({ options, close }) {
  const [q, setQ] = useState('');
  const shown = options.filter(o => o[0].toLowerCase().includes(q.toLowerCase()));
  return <div className="modal" onClick={close}><div className="panel menu" onClick={e => e.stopPropagation()}>
    <input autoFocus placeholder="Go To" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); close(); shown[0]?.[2](); } }} />
    {shown.map(([label, key, go]) => <button key={label} onClick={() => { close(); go(); }}>{label}<kbd>{key}</kbd></button>)}
  </div></div>;
}

export function QuickLedger({ co, close, reload }) {
  async function save(e) {
    e.preventDefault();
    const x = Object.fromEntries(new FormData(e.currentTarget));
    await run(sb.from('ledgers').insert({ ...x, company_id: co.id }));
    toast('Ledger created');
    await reload();
    close();
  }
  return <div className="modal"><form className="panel menu" onSubmit={save}>
    <b>New ledger</b>
    <input name="name" placeholder="Name" required autoFocus />
    <select name="grp" aria-label="Group">{Object.keys(GROUPS).map(g => <option key={g}>{g}</option>)}</select>
    <button className="go">Create</button><button type="button" onClick={close}>Cancel</button>
  </form></div>;
}
