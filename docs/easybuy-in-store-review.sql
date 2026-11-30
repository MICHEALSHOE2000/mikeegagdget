begin;
create table public.shop_iphone_plan_visit_contact (
 id uuid primary key references public.shop_iphone_plan_applications, full_name text not null,
 phone text not null check(phone ~ '^[+]234[0-9]{10}$'), email text, statement_key uuid unique
);
revoke all on public.shop_iphone_plan_visit_contact from public,anon,authenticated,service_role;
grant select on public.shop_iphone_plan_visit_contact to service_role;
create function public.shop_iphone_plan_submit_in_store(p jsonb) returns text language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 a public.shop_iphone_plan_applications;
 s public.shop_iphone_plan_settings;
 c record;
 ident jsonb := p->'identity';
 expected_quote jsonb;
 months int;
 frequency text;
 price_k bigint; deposit_k bigint; balance_k bigint; interest_k bigint;
 repayable_k bigint; regular_k bigint; last_k bigint; n int;
 attempt int;
begin
 perform pg_advisory_xact_lock(hashtextextended(p->>'id',0));
 select * into a from public.shop_iphone_plan_applications where id=(p->>'id')::uuid;
 if found then
  if a.retry_hash is distinct from p->>'retry_hash' or a.quote is distinct from p->'quote'
  then raise exception 'request conflict'; end if;
  return a.reference;
 end if;
 select * into strict s from public.shop_iphone_plan_settings order by revision desc limit 1;
 select * into strict c from public.shop_deal_catalogue() where sku=p->'device'->>'sku';
 if not s.enabled or s.revision is distinct from (p->>'revision')::int
 or c.enabled is not true or to_jsonb(c) is distinct from p->'source'
 or c.product_data->>'brand' is distinct from 'Apple'
 or coalesce(c.product_data->>'category','') not in ('iphones','wifi-only')
 or (cardinality(s.allowlist)>0 and (c.sku=any(s.allowlist)) is not true)
 or c.price_ngn is null or c.price_ngn not between 1 and 100000000
 or coalesce((c.product_data->>'reviewRequired')::boolean,false)
 or c.product_data->>'stockStatus'='out_of_stock'
 or c.product_data->'stockQty'='0'::jsonb
 then raise exception 'variant or settings unavailable'; end if;

 months := (p->'quote'->>'months')::int;
 frequency := p->'quote'->>'frequency';
 if (months=any(s.durations)) is not true or (frequency=any(s.frequencies)) is not true
 then raise exception 'unsupported repayment terms'; end if;

 -- Mirror pricedVariant(): apply an active eligible deal once, rounded to whole naira.
 price_k := c.price_ngn * 100;
 if coalesce(c.deal_position,0)>0 and c.sku !~ '^iphone-18(-|[|]|$)' then
  price_k := ((c.price_ngn*9+5)/10)*100;
 end if;
 -- All remaining amounts use integer kobo. Positive half-kobo ties round upward.
 deposit_k := (price_k*s.deposit_bps+5000)/10000;
 balance_k := price_k-deposit_k;
 interest_k := (balance_k*s.rate_bps*months+5000)/10000;
 repayable_k := balance_k+interest_k;
 n := months * case when frequency='weekly' then 4 else 1 end;
 regular_k := case when n=1 then repayable_k
  else ((repayable_k+n*10000-1)/(n*10000))*10000 end;
 last_k := repayable_k-regular_k*(n-1);
 if least(deposit_k,balance_k,last_k)<=0 then raise exception 'unavailable schedule'; end if;
 expected_quote := jsonb_build_object(
  'price',price_k,'deposit',deposit_k,'balance',balance_k,'interest',interest_k,
  'repayable',repayable_k,'count',n,'regular',regular_k,'last',last_k,
  'adjustment',regular_k-last_k,'total',deposit_k+repayable_k,
  'months',months,'frequency',frequency,'deposit_bps',s.deposit_bps,'rate_bps',s.rate_bps);
 if expected_quote is distinct from p->'quote' then raise exception 'quote mismatch'; end if;

 for attempt in 1..16 loop
  insert into public.shop_iphone_plan_applications(id,retry_hash,revision,device,quote,proposed,visit,consent_version)
  values((p->>'id')::uuid,p->>'retry_hash',s.revision,p->'device',expected_quote,p->'proposed',(p->>'visit')::date,p->>'consent_version')
  on conflict(reference) do nothing returning * into a;
  exit when found;
 end loop;
 if a.id is null then raise exception 'unable to allocate a reference'; end if;
 insert into public.shop_iphone_plan_visit_contact values(a.id,ident->>'name',ident->>'phone',ident->>'email',(ident->>'statement_key')::uuid);
 return a.reference;
end $$;
revoke all on function public.shop_iphone_plan_submit_in_store(jsonb) from public,anon,authenticated;
grant execute on function public.shop_iphone_plan_submit_in_store(jsonb) to service_role;
commit;
