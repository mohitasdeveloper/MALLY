create table companies(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, name text not null, fy_start date not null);
create table ledgers(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade, name text not null, grp text not null, opening numeric(14,2) not null default 0, unique(company_id,name), unique(id,company_id));
create table items(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade, name text not null, unit text not null default 'Nos', open_qty numeric(14,3) not null default 0, open_rate numeric(14,2) not null default 0, unique(company_id,name), unique(id,company_id));
create table vouchers(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade, type text not null check(type in ('Contra','Payment','Receipt','Journal','Sales','Purchase')), number int not null, date date not null, narration text, unique(company_id,type,number), unique(id,company_id));
create table entries(id uuid primary key default gen_random_uuid(), company_id uuid not null, voucher_id uuid not null, ledger_id uuid not null, amount numeric(14,2) not null,
 foreign key(voucher_id,company_id) references vouchers(id,company_id) on delete cascade, foreign key(ledger_id,company_id) references ledgers(id,company_id));
create table stock_moves(id uuid primary key default gen_random_uuid(), company_id uuid not null, voucher_id uuid not null, item_id uuid not null, qty numeric(14,3) not null, rate numeric(14,2) not null,
 foreign key(voucher_id,company_id) references vouchers(id,company_id) on delete cascade, foreign key(item_id,company_id) references items(id,company_id));

alter table companies enable row level security;
create policy own on companies for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create function owns(c uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from companies where id=c and user_id=auth.uid()) $$;
do $$ declare t text; begin
 foreach t in array array['ledgers','items','vouchers','entries','stock_moves'] loop
  execute format('alter table %I enable row level security',t);
  execute format('create policy own on %I for all using (owns(company_id)) with check (owns(company_id))',t);
 end loop; end $$;
grant select,insert,update,delete on companies,ledgers,items,vouchers,entries,stock_moves to authenticated;

create function seed() returns trigger language plpgsql as $$ begin
 insert into ledgers(company_id,name,grp) values (new.id,'Cash','Cash-in-Hand'),(new.id,'Sales','Sales Accounts'),(new.id,'Purchase','Purchase Accounts');
 return new; end $$;
create trigger seed after insert on companies for each row execute function seed();

create function post_voucher(c uuid, vtype text, vdate date, narr text, lines jsonb, stock jsonb) returns uuid language plpgsql as $$
declare v uuid; n int;
begin
 perform 1 from companies where id=c for update;
 if not found then raise exception 'Company not found'; end if;
 if jsonb_array_length(lines)<2 or (select sum((x->>'amount')::numeric) from jsonb_array_elements(lines) x)<>0 then
  raise exception 'Debit and credit totals must match'; end if;
 select coalesce(max(number),0)+1 into n from vouchers where company_id=c and type=vtype;
 insert into vouchers(company_id,type,number,date,narration) values(c,vtype,n,vdate,narr) returning id into v;
 insert into entries(company_id,voucher_id,ledger_id,amount) select c,v,(x->>'ledger_id')::uuid,(x->>'amount')::numeric from jsonb_array_elements(lines) x;
 insert into stock_moves(company_id,voucher_id,item_id,qty,rate) select c,v,(x->>'item_id')::uuid,(x->>'qty')::numeric,(x->>'rate')::numeric from jsonb_array_elements(stock) x;
 return v;
end $$;
grant execute on function post_voucher to authenticated;
