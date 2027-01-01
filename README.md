# Mally

## Deploy
1. Create a project at supabase.com. Open SQL Editor, paste `supabase/schema.sql`, run it once. Then run `supabase/v2.sql` once. Upgrading an existing Mally: run only v2.sql, then redeploy. Finally run `supabase/v3.sql` once, then `supabase/v4.sql` once, then `supabase/v5.sql` once.
2. Authentication > Sign In / Providers > Email: turn OFF "Confirm email".
3. Copy the Project URL and the anon (or publishable) key.
4. Push this folder to GitHub and import it in Vercel (or run `npx vercel` here).
5. In Vercel add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then redeploy.

## Run locally
Copy `.env.example` to `.env.local`, fill it in, then `npm install && npm run dev`.

## Use
Create account > create company > Masters (ledgers, items) > Vouchers (F4-F9) > Reports.
Stock is valued at weighted average cost. To correct a voucher, press Edit in Day Book. Shortcuts: Alt+F6 credit note, Alt+F5 debit note, Alt+F7 stock transfer, Ctrl+A save, Alt+G Go To, Esc back.

Phone view: open `/mobile` on your site.
