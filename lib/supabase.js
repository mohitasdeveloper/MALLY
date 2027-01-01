import { createClient } from '@supabase/supabase-js';
export const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'missing');
export async function run(query) {
  const { data, error } = await query;
  if (error) {
    toast({ 23503: 'Cannot delete: it is used in a voucher.', 23505: 'That name, SKU or barcode already exists.' }[error.code] || error.message, true);
    throw error;
  }
  return data;
}
export function toast(text, bad) {
  const d = document.createElement('div');
  d.className = bad ? 'toast bad' : 'toast';
  d.role = 'status';
  d.textContent = text;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 3500);
}
