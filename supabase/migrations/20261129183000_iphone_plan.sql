-- Review copy. All write targets are created below. Storage is provisioned separately.
create table public.shop_iphone_plan_settings (
 revision integer primary key, enabled boolean not null default false,
 deposit_bps integer not null default 5000 check(deposit_bps between 1 and 9999),
 rate_bps integer not null default 2000 check(rate_bps between 0 and 10000),
 durations integer[] not null default '{1,2,3}' check(cardinality(durations)>0 and durations <@ array[1,2,3]),
 frequencies text[] not null default '{weekly,monthly}' check(cardinality(frequencies)>0 and frequencies <@ array['weekly','monthly']),
 allowlist text[] not null default '{}', actor uuid, created_at timestamptz not null default now()
);
insert into public.shop_iphone_plan_settings(revision) values(1);
create table public.shop_iphone_plan_applications (
 id uuid primary key, reference text not null unique default ('MGP-'||upper(left(gen_random_uuid()::text,6))),
 retry_hash text not null, revision integer not null references public.shop_iphone_plan_settings,
 device jsonb not null, quote jsonb not null, proposed jsonb not null, visit date not null,
 consent_version text not null, consent_at timestamptz not null default now(),
 status text not null default 'New' check(status in ('New','Verified','Approved','Collected','Paying','Completed','Declined')),
 deposit_received boolean not null default false, agreed_on date, terminal_at timestamptz, legal_hold boolean not null default false,
 check((quote->>'total')::bigint=(quote->>'deposit')::bigint+(quote->>'repayable')::bigint),
 check((quote->>'last')::bigint>0 and (quote->>'regular')::bigint*((quote->>'count')::int-1)+(quote->>'last')::bigint=(quote->>'repayable')::bigint)
);
create table public.shop_iphone_plan_identity (
 id uuid primary key references public.shop_iphone_plan_applications, full_name text not null,
 phone text not null check(phone ~ '^[+]234[0-9]{10}$'), email text,
 nin_cipher text not null, last4 text not null check(last4 ~ '^[0-9]{4}$'), statement_key uuid unique
);
create table public.shop_iphone_plan_schedule (
 id uuid references public.shop_iphone_plan_applications, seq integer check(seq between 1 and 12),
 due date not null, expected bigint not null check(expected>0),primary key(id,seq),unique(id,due)
);
create table public.shop_iphone_plan_payments (
 receipt uuid primary key, id uuid not null, seq integer not null, received bigint not null check(received>0),
 actor uuid not null, created_at timestamptz not null default now(),
 foreign key(id,seq) references public.shop_iphone_plan_schedule
);
create table public.shop_iphone_plan_audit (
 event_id uuid primary key, id uuid references public.shop_iphone_plan_applications,
 action text not null, actor uuid not null, created_at timestamptz not null default now()
);
create index shop_iphone_plan_due on public.shop_iphone_plan_schedule(due);
create index shop_iphone_plan_payment_item on public.shop_iphone_plan_payments(id,seq);
create index shop_iphone_plan_audit_id on public.shop_iphone_plan_audit(id);
create table public.shop_iphone_plan_rate (
 token text primary key, started timestamptz not null default now(), hits int not null
);
create function public.shop_iphone_plan_limit(p_token text,p_max int,p_seconds int) returns boolean
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v int;
begin
 insert into public.shop_iphone_plan_rate as r(token,hits) values(p_token,1)
 on conflict(token) do update set hits=case when r.started+make_interval(secs=>p_seconds)<=now() then 1 else least(r.hits+1,p_max+1) end,
 started=case when r.started+make_interval(secs=>p_seconds)<=now() then now() else r.started end returning hits into v;
 return v<=p_max;
end $$;
create function public.shop_iphone_plan_submit(p jsonb) returns text language plpgsql security definer set search_path=pg_catalog,public as $$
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
 insert into public.shop_iphone_plan_identity values(a.id,ident->>'name',ident->>'phone',ident->>'email',ident->>'cipher',ident->>'last4',(ident->>'statement_key')::uuid);
 return a.reference;
end $$;
create function public.shop_iphone_plan_action(p jsonb) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare a public.shop_iphone_plan_applications; op text=p->>'action'; actor_id uuid=(p->>'actor')::uuid; rid uuid=(p->>'request')::uuid; amount bigint; owed bigint; item int; target text; prev public.shop_iphone_plan_audit;
begin
 if not exists(select 1 from public.shop_admins where user_id=actor_id) then raise exception 'administrator required';end if;
 select * into strict a from public.shop_iphone_plan_applications where id=(p->>'id')::uuid for update;
 select * into prev from public.shop_iphone_plan_audit where event_id=rid;
 if found then
  if prev.id<>a.id or prev.actor<>actor_id or prev.action<>op then raise exception 'request conflict';end if;
  if op='payment' and not exists(select 1 from public.shop_iphone_plan_payments where receipt=rid and seq=(p->>'seq')::int and received=(p->>'amount')::bigint) then raise exception 'receipt conflict';end if;
  return;
 end if;
 case
 when op='verify' and a.status='New' then target='Verified';
 when op='decline' and a.status in ('New','Verified') then target='Declined';
 when op='approve' and a.status='Verified' and p->>'agreement'='accepted' then
  if jsonb_array_length(p->'schedule')<>(a.quote->>'count')::int or (p->>'start')::date is null then raise exception 'schedule required';end if;
  insert into public.shop_iphone_plan_schedule select a.id,x.seq,x.due,x.expected from jsonb_to_recordset(p->'schedule') as x(seq int,due date,expected bigint);
  if (select sum(expected) from public.shop_iphone_plan_schedule where id=a.id)<>(a.quote->>'repayable')::bigint then raise exception 'schedule mismatch';end if;
  update public.shop_iphone_plan_applications set agreed_on=(p->>'start')::date where id=a.id;target='Approved';
 when op='deposit' and a.status='Approved' and not a.deposit_received then update public.shop_iphone_plan_applications set deposit_received=true where id=a.id;
 when op='collect' and a.status='Approved' and a.deposit_received then target='Collected';
 when op='payment' and a.status in ('Collected','Paying') then
  item=(p->>'seq')::int; amount=(p->>'amount')::bigint;
  select expected-coalesce((select sum(received) from public.shop_iphone_plan_payments where id=a.id and seq=item),0) into strict owed from public.shop_iphone_plan_schedule where id=a.id and seq=item;
  if amount>owed or amount<=0 then raise exception 'amount outside outstanding';end if;
  insert into public.shop_iphone_plan_payments(receipt,id,seq,received,actor) values(rid,a.id,item,amount,actor_id);
  if (select sum(received) from public.shop_iphone_plan_payments where id=a.id)=(a.quote->>'repayable')::bigint then target='Completed';else target='Paying';end if;
 when op in ('reveal','statement') then null;
 else raise exception 'action unavailable';end case;
 if target is not null then update public.shop_iphone_plan_applications set status=target,terminal_at=case when target in ('Completed','Declined') then now() end where id=a.id;end if;
 insert into public.shop_iphone_plan_audit(event_id,id,action,actor) values(rid,a.id,op,actor_id);
end $$;
alter table public.shop_iphone_plan_settings enable row level security;
alter table public.shop_iphone_plan_applications enable row level security;
alter table public.shop_iphone_plan_identity enable row level security;
alter table public.shop_iphone_plan_schedule enable row level security;
alter table public.shop_iphone_plan_payments enable row level security;
alter table public.shop_iphone_plan_audit enable row level security;
alter table public.shop_iphone_plan_rate enable row level security;
revoke all on table
 public.shop_iphone_plan_settings, public.shop_iphone_plan_applications,
 public.shop_iphone_plan_identity, public.shop_iphone_plan_schedule,
 public.shop_iphone_plan_payments, public.shop_iphone_plan_audit,
 public.shop_iphone_plan_rate from public, anon, authenticated, service_role;
grant select on table
 public.shop_iphone_plan_settings, public.shop_iphone_plan_applications,
 public.shop_iphone_plan_identity, public.shop_iphone_plan_schedule,
 public.shop_iphone_plan_payments, public.shop_iphone_plan_audit,
 public.shop_iphone_plan_rate to service_role;
revoke all on function public.shop_iphone_plan_limit(text,integer,integer),
 public.shop_iphone_plan_submit(jsonb), public.shop_iphone_plan_action(jsonb)
 from public, anon, authenticated;
grant execute on function public.shop_iphone_plan_limit(text,integer,integer),
 public.shop_iphone_plan_submit(jsonb), public.shop_iphone_plan_action(jsonb)
 to service_role;
grant insert on public.shop_iphone_plan_settings to service_role;
create view public.shop_iphone_plan_retention with(security_invoker=true) as
 select id,terminal_at+interval '90 days' as review_on,legal_hold from public.shop_iphone_plan_applications where terminal_at is not null;
revoke all on public.shop_iphone_plan_retention from public,anon,authenticated;
grant select on public.shop_iphone_plan_retention to service_role;
