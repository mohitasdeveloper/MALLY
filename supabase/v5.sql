-- Run once, after v4.sql
alter table companies add email text, add website text, add city text, add state text, add pincode text, add pan text, add bank text, add account_no text, add ifsc text, add upi text, add terms text, add logo text;
alter table ledgers add address text, add phone text;
