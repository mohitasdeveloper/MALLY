-- Run once, after schema.sql
alter table vouchers drop constraint vouchers_type_check;
alter table vouchers add constraint vouchers_type_check check(type in ('Contra','Payment','Receipt','Journal','Sales','Purchase','Credit Note','Debit Note','Stock Journal'));
create table godowns(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade, name text not null, unique(company_id,name), unique(id,company_id));
alter table godowns enable row level security;
create policy own on godowns for all using (owns(company_id)) with check (owns(company_id));
grant select,insert,update,delete on godowns to authenticated;
alter table stock_moves add godown_id uuid, add foreign key(godown_id,company_id) references godowns(id,company_id);
drop function post_voucher(uuid,text,date,text,jsonb,jsonb);
create function post_voucher(c uuid, vid uuid, vtype text, vdate date, narr text, lines jsonb, stock jsonb) returns uuid language plpgsql as $$
declare v uuid := vid; n int;
begin
 perform 1 from companies where id=c for update;
 if not found then raise exception 'Company not found'; end if;
 if vtype='Stock Journal' then
  if jsonb_array_length(lines)<>0 or jsonb_array_length(stock)=0 or (select sum((x->>'qty')::numeric) from jsonb_array_elements(stock) x)<>0 then raise exception 'Invalid stock transfer'; end if;
 elsif jsonb_array_length(lines)<2 or (select sum((x->>'amount')::numeric) from jsonb_array_elements(lines) x)<>0 then
  raise exception 'Debit and credit totals must match';
 end if;
 if vid is null then
  select coalesce(max(number),0)+1 into n from vouchers where company_id=c and type=vtype;
  insert into vouchers(company_id,type,number,date,narration) values(c,vtype,n,vdate,narr) returning id into v;
 else
  update vouchers set date=vdate, narration=narr where id=vid and company_id=c and type=vtype;
  if not found then raise exception 'Voucher not found'; end if;
  delete from entries where voucher_id=vid;
  delete from stock_moves where voucher_id=vid;
 end if;
 insert into entries(company_id,voucher_id,ledger_id,amount) select c,v,(x->>'ledger_id')::uuid,(x->>'amount')::numeric from jsonb_array_elements(lines) x;
 insert into stock_moves(company_id,voucher_id,item_id,godown_id,qty,rate) select c,v,(x->>'item_id')::uuid,(x->>'godown_id')::uuid,(x->>'qty')::numeric,(x->>'rate')::numeric from jsonb_array_elements(stock) x;
 return v;
end $$;
grant execute on function post_voucher to authenticated;
