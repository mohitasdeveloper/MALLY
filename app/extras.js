'use client';
import { money, r2, report } from '../lib/reports';

const ONES = ' One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const TENS = '  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return (TENS[Math.floor(n / 10)] + ' ' + ONES[n % 10]).trim();
  const [size, unit] = [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']].find(([s]) => n >= s);
  return (words(Math.floor(n / size)) + ' ' + unit + ' ' + words(n % size)).trim();
}

export function Invoice({ co, data, v, close }) {
  const byId = Object.fromEntries([...data.ledgers, ...data.items].map(x => [x.id, x]));
  const total = r2(v.entries.reduce((s, e) => s + Math.max(+e.amount, 0), 0));
  const party = byId[v.entries.find(e => e.amount > 0)?.ledger_id];
  const paise = Math.round(total * 100);
  const line = (...parts) => parts.filter(Boolean).join(', ');
  return <main>
    <div className="row np"><button onClick={close}>Back <kbd>Esc</kbd></button><button className="go" onClick={() => window.print()}>Print / save PDF <kbd>Alt+P</kbd></button></div>
    <div className="panel">
      <div className="row between">
        <div><h2>{co.name}</h2><div>{line(co.address, co.city, co.state, co.pincode)}</div><div>{line(co.phone, co.email, co.website)}</div>{co.pan && <div>PAN: {co.pan}</div>}</div>
        {co.logo && <img className="logo" src={co.logo} alt="" />}
      </div>
      <h3>Invoice</h3>
      <div className="row between"><div>Bill to: <b>{party?.name}</b><div>{line(party?.address, party?.phone)}</div></div><span>No. {v.number}, dated {v.date}</span></div>
      <table>
        <thead><tr><th>#</th><th>Item</th><th className="n">Qty</th><th className="n">Rate</th><th className="n">Amount</th></tr></thead>
        <tbody>
          {v.stock_moves.map((m, i) => <tr key={m.id}><td>{i + 1}</td><td>{byId[m.item_id]?.name}</td><td className="n">{Math.abs(m.qty)} {byId[m.item_id]?.unit}</td><td className="n">{money(m.rate)}</td><td className="n">{money(r2(Math.abs(m.qty) * m.rate))}</td></tr>)}
          <tr><th colSpan={4}>Total</th><th className="n">₹ {money(total)}</th></tr>
        </tbody>
      </table>
      <p>Rupees {words(Math.floor(paise / 100)) || 'Zero'}{paise % 100 ? ' and ' + words(paise % 100) + ' Paise' : ''} Only</p>
      {v.narration && <p>{v.narration}</p>}
      <div className="row between">
        <div>
          {(co.bank || co.account_no) && <div>Bank: {line(co.bank, co.account_no && 'A/c ' + co.account_no, co.ifsc && 'IFSC ' + co.ifsc)}</div>}
          {co.upi && <div>UPI: {co.upi}</div>}
          {co.terms && <div>Terms: {co.terms}</div>}
        </div>
        <p className="sign">For {co.name}<br /><br /><br />Authorised signatory</p>
      </div>
    </div>
  </main>;
}

export async function backup(co, data) {
  const XLSX = await import('xlsx');
  const { ledgers, items, godowns, vouchers } = data;
  const name = Object.fromEntries([...ledgers, ...items, ...godowns].map(x => [x.id, x.name]));
  const wb = XLSX.utils.book_new();
  const add = (title, sheet) => XLSX.utils.book_append_sheet(wb, sheet, title);
  const list = (title, rows) => add(title, XLSX.utils.json_to_sheet(rows));
  const strip = ({ id, company_id, ...rest }) => rest;
  const ref = v => ({ Date: v.date, Type: v.type, No: v.number });
  list('Company', [(({ id, user_id, logo, ...rest }) => rest)(co)]);
  list('Ledgers', ledgers.map(strip));
  list('Items', items.map(strip));
  list('Godowns', godowns.map(strip));
  list('Voucher entries', vouchers.flatMap(v => v.entries.map(e => ({ ...ref(v), Ledger: name[e.ledger_id], Debit: e.amount > 0 ? +e.amount : null, Credit: e.amount < 0 ? -e.amount : null, Narration: v.narration }))));
  list('Stock movements', vouchers.flatMap(v => v.stock_moves.map(m => ({ ...ref(v), Item: name[m.item_id], Godown: name[m.godown_id] || 'Main', Qty: +m.qty, Rate: +m.rate, Narration: v.narration }))));
  ['Trial Balance', 'Profit & Loss', 'Balance Sheet', 'Stock Summary'].forEach(t => {
    const r = report(t, data, '9999-12-31');
    add(t, XLSX.utils.aoa_to_sheet([r.head, ...r.rows]));
  });
  XLSX.writeFile(wb, co.name.replace(/[\\/:*?"<>|]/g, '-') + ' backup.xlsx');
}
