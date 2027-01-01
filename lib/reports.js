export const GROUPS = { 'Capital Account':'L', 'Loans':'L', 'Sundry Creditors':'L', 'Current Liabilities':'L', 'Fixed Assets':'A', 'Current Assets':'A', 'Sundry Debtors':'A', 'Cash-in-Hand':'A', 'Bank Accounts':'A', 'Sales Accounts':'T', 'Direct Incomes':'T', 'Purchase Accounts':'T', 'Direct Expenses':'T', 'Indirect Incomes':'P', 'Indirect Expenses':'P' };
export const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const money = n => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const drcr = n => money(Math.abs(n)) + (n < 0 ? ' Cr' : ' Dr');
const dr = n => n > 0 ? r2(n) : '';
const cr = n => n < 0 ? r2(-n) : '';
const sum = (rows, i) => r2(rows.reduce((s, x) => s + (+x[i] || 0), 0));

export function report(name, data, upto, ledgerId, from = '') {
  const { ledgers, items, vouchers, godowns } = data;
  const vs = vouchers.filter(v => v.date <= upto);
  const names = Object.fromEntries(ledgers.map(l => [l.id, l.name]));
  const bal = Object.fromEntries(ledgers.map(l => [l.id, +l.opening]));
  vs.forEach(v => v.entries.forEach(e => { bal[e.ledger_id] = r2(bal[e.ledger_id] + +e.amount); }));
  const stock = items.map(it => {
    let inQ = +it.open_qty, inV = inQ * it.open_rate, out = 0;
    vs.forEach(v => v.stock_moves.forEach(m => {
      if (m.item_id !== it.id) return;
      if (v.type === 'Purchase' || v.type === 'Debit Note') { inQ += +m.qty; inV += m.qty * m.rate; } else out -= +m.qty;
    }));
    const qty = inQ - out, rate = inQ ? inV / inQ : 0;
    return { ...it, inward: inQ - it.open_qty, out, qty, rate, value: r2(qty * rate) };
  });
  const OS = r2(items.reduce((s, i) => s + i.open_qty * i.open_rate, 0));
  const CS = r2(stock.reduce((s, i) => s + i.value, 0));
  const of = types => ledgers.filter(l => types.includes(GROUPS[l.grp]) && bal[l.id]);
  const trading = of('T'), indirect = of('P');
  const GP = r2(CS - OS - trading.reduce((s, l) => s + bal[l.id], 0));
  const NP = r2(GP - indirect.reduce((s, l) => s + bal[l.id], 0));
  const diff = r2(ledgers.reduce((s, l) => s + +l.opening, 0) + OS);

  if (name === 'State') return { bal, CS };
  if (name === 'Register') {
    const rows = vs.filter(v => v.type === ledgerId && v.date >= from).map(v => [v.date, String(v.number), v.entries.map(e => names[e.ledger_id]).join(', '), r2(v.entries.reduce((s, e) => s + Math.max(+e.amount, 0), 0))]);
    return { head: ['Date', 'No.', 'Ledgers', 'Amount'], rows: [...rows, ['Total', '', '', sum(rows, 3)]] };
  }
  if (name === 'Summary') {
    const g = (...groups) => r2(ledgers.filter(l => groups.includes(l.grp)).reduce((s, l) => s + bal[l.id], 0));
    return { 'Cash and bank': g('Cash-in-Hand', 'Bank Accounts'), Receivables: g('Sundry Debtors'), Payables: r2(-g('Sundry Creditors')), 'Net profit': NP, 'Stock value': CS };
  }
  if (name === 'Trial Balance') {
    const rows = of('ALTP').map(l => [l.name, dr(bal[l.id]), cr(bal[l.id])]);
    if (OS) rows.push(['Opening stock', OS, '']);
    if (diff) rows.push(['Difference in opening balances', cr(diff), dr(diff)]);
    return { head: ['Ledger', 'Debit', 'Credit'], rows: [...rows, ['Total', sum(rows, 1), sum(rows, 2)]] };
  }
  if (name === 'Profit & Loss') {
    const prior = from ? report('State', { ...data, vouchers: vouchers.filter(v => v.date < from) }, upto) : null;
    const amt = l => r2(bal[l.id] - (prior ? prior.bal[l.id] : 0));
    const open = prior ? prior.CS : OS;
    const part = t => ledgers.filter(l => GROUPS[l.grp] === t && amt(l));
    const net = list => list.reduce((s, l) => s + amt(l), 0);
    const line = l => [l.name, dr(amt(l)), cr(amt(l))];
    const gp = r2(CS - open - net(part('T'))), np = r2(gp - net(part('P')));
    return { head: ['Particulars', 'Expense', 'Income'], rows: [['Opening stock', open, ''], ...part('T').map(line), ['Closing stock', '', CS], [gp < 0 ? 'Gross loss' : 'Gross profit', '', gp], ...part('P').map(line), [np < 0 ? 'Net loss' : 'Net profit', '', np]] };
  }
  if (name === 'Balance Sheet') {
    const rows = of('AL').map(l => [l.name + ' (' + l.grp + ')', cr(bal[l.id]), dr(bal[l.id])]);
    rows.push(['Closing stock', '', CS]);
    rows.push([NP < 0 ? 'Net loss' : 'Net profit', dr(NP), cr(NP)]);
    if (diff) rows.push(['Difference in opening balances', dr(diff), cr(diff)]);
    return { head: ['Particulars', 'Liabilities', 'Assets'], rows: [...rows, ['Total', sum(rows, 1), sum(rows, 2)]] };
  }
  if (name === 'Stock Summary') {
    const places = godowns.length ? [{ id: null, name: 'Main' }, ...godowns] : [];
    const moved = (item, g) => vs.reduce((a, v) => a + v.stock_moves.reduce((b, m) => b + (m.item_id === item && m.godown_id === g ? +m.qty : 0), 0), 0);
    const at = (s, g) => String(r2((g ? 0 : +s.open_qty) + moved(s.id, g)));
    return { head: ['Item', 'Unit', ...places.map(p => p.name), 'Inward', 'Outward', 'Closing qty', 'Avg rate', 'Value'], rows: [...stock.map(s => [s.name, s.unit, ...places.map(p => at(s, p.id)), String(r2(s.inward)), String(r2(s.out)), String(r2(s.qty)), s.rate, s.value]), ['Total', ...Array(places.length + 5).fill(''), CS]] };
  }

  const l = ledgers.find(x => x.id === ledgerId);
  if (!l) return { head: ['Choose a ledger above'], rows: [] };
  let b = +l.opening;
  const rows = [['', '', 'Opening balance', '', '', drcr(b)]];
  vs.forEach(v => v.entries.filter(e => e.ledger_id === l.id).forEach(e => {
    b = r2(b + +e.amount);
    if (v.date < from) rows[0][5] = drcr(b);
    else rows.push([v.date, v.type + ' ' + v.number, v.entries.filter(x => x.ledger_id !== l.id).map(x => names[x.ledger_id]).join(', '), dr(+e.amount), cr(+e.amount), drcr(b)]);
  }));
  return { head: ['Date', 'Voucher', 'Particulars', 'Debit', 'Credit', 'Balance'], rows };
}
