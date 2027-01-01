-- Run once, after v2.sql
alter table items add sku text, add barcode text, add grp text, add note text,
 add buy_price numeric(14,2) not null default 0, add sell_price numeric(14,2) not null default 0,
 add reorder_level numeric(14,3) not null default 0;
create unique index on items(company_id, lower(sku));
create unique index on items(company_id, lower(barcode));
