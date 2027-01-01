import { sb, run } from './supabase';
async function all(id, table, cols = '*', sort = 'name') {
  let out = [];
  for (let i = 0; ; i += 1000) {
    const d = await run(sb.from(table).select(cols).eq('company_id', id).order(sort).order('id').range(i, i + 999));
    out = out.concat(d);
    if (d.length < 1000) return out;
  }
}
export async function loadBooks(id) {
  const [ledgers, items, godowns, vouchers] = await Promise.all([all(id, 'ledgers'), all(id, 'items'), all(id, 'godowns'), all(id, 'vouchers', '*, entries(*), stock_moves(*)', 'date')]);
  return { ledgers, items, godowns, vouchers };
}
