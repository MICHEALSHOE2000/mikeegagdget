-- Store Assistant (version 2): create products and change many prices/stock levels from plain-language
-- instructions, with one history entry per change and one-tap undo.
-- Additive only: one new table, one new nullable column, two new functions. No existing row is changed.
-- The AI never writes SQL. The server sends a list of checked operations; these functions validate every one again.
begin;

create table if not exists public.shop_change_batches(
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 summary text not null default '',
 source_text text not null default '',
 ops jsonb not null,               -- what was done, with the values before and after, so it can be undone
 created_at timestamptz not null default now(),
 undone_at timestamptz,
 undo_report jsonb
);
alter table public.shop_change_batches enable row level security;  -- no policies: only the server (service_role) reads it
alter table public.shop_admin_audit add column if not exists batch_id uuid;

-- Apply a list of changes in one transaction. p_ops items:
--  {"op":"create","sku":"slug|label","price":280000,"enabled":true,"product_data":{...}}
--  {"op":"update","sku":"...","updated_at":"...","price":290000,"enabled":true,"stock_status":"out_of_stock"}
create or replace function public.shop_admin_apply_changes(p_actor uuid,p_summary text,p_source text,p_ops jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare op jsonb; old checkout_inventory%rowtype; saved checkout_inventory%rowtype; done jsonb:='[]'; batch uuid:=gen_random_uuid();
 v_price bigint; v_enabled boolean; v_data jsonb; v_stock text;
begin
 if not exists(select 1 from auth.users u join shop_admins a on a.user_id=u.id where u.id=p_actor and u.email_confirmed_at is not null) then raise exception 'Administrator access required';end if;
 if jsonb_typeof(p_ops)<>'array' or jsonb_array_length(p_ops)=0 or jsonb_array_length(p_ops)>300 then raise exception 'Send between 1 and 300 changes';end if;
 for op in select * from jsonb_array_elements(p_ops) loop
  v_price:=nullif(op->>'price','')::bigint;
  if v_price is not null and (v_price<1000 or v_price>100000000) then raise exception 'Invalid price for %',op->>'sku';end if;
  if op->>'op'='create' then
   v_data:=op->'product_data';v_enabled:=coalesce((op->>'enabled')::boolean,false);
   if coalesce(op->>'sku','')!~'^[a-z0-9][a-z0-9-]{1,80}\|[^|]{1,120}$' then raise exception 'Invalid product code %',op->>'sku';end if;
   if jsonb_typeof(v_data)<>'object' or coalesce(v_data->>'slug','')='' or split_part(op->>'sku','|',1)<>v_data->>'slug' or coalesce(v_data->>'model','')='' or coalesce(v_data->>'category','')='' or coalesce((v_data->>'dynamic')::boolean,false) is not true then raise exception 'Incomplete product details for %',op->>'sku';end if;
   if v_enabled and v_price is null then raise exception 'A product on sale needs a price: %',op->>'sku';end if;
   if exists(select 1 from checkout_inventory where sku=op->>'sku') then raise exception 'Already exists: %',op->>'sku';end if;
   insert into checkout_inventory(sku,price_ngn,enabled,product_data) values(op->>'sku',v_price,v_enabled,v_data||jsonb_build_object('sku',op->>'sku')) returning * into saved;
   insert into shop_admin_audit(actor_id,sku,previous_value,new_value,batch_id) values(p_actor,saved.sku,'{}'::jsonb,jsonb_build_object('created',true,'price',saved.price_ngn,'enabled',saved.enabled),batch);
   done:=done||jsonb_build_array(jsonb_build_object('op','create','sku',saved.sku,'saved_at',saved.updated_at));
  elsif op->>'op'='update' then
   select * into old from checkout_inventory where sku=op->>'sku' for update;
   if not found then raise exception 'Not found: %',op->>'sku';end if;
   if old.updated_at<>(op->>'updated_at')::timestamptz then raise exception 'Changed since you checked: %. Check again.',op->>'sku';end if;
   v_price:=case when op ? 'price' then v_price else old.price_ngn end;
   v_enabled:=case when op ? 'enabled' then (op->>'enabled')::boolean else old.enabled end;
   v_stock:=op->>'stock_status';
   if v_stock is not null and v_stock not in ('','in_stock','out_of_stock') then raise exception 'Invalid stock status';end if;
   if v_enabled and v_price is null then raise exception 'A product on sale needs a price: %',op->>'sku';end if;
   if v_enabled and coalesce((old.product_data->>'reviewRequired')::boolean,false) then raise exception 'Needs catalogue checking first: %',op->>'sku';end if;
   update checkout_inventory set price_ngn=v_price,enabled=v_enabled,
    product_data=case when v_stock is null then product_data else (product_data-'stockQty'-'availabilityDate')||jsonb_build_object('stockStatus',v_stock) end,
    updated_at=clock_timestamp() where sku=old.sku returning * into saved;
   insert into shop_admin_audit(actor_id,sku,previous_value,new_value,batch_id) values(p_actor,saved.sku,
    jsonb_build_object('price',old.price_ngn,'enabled',old.enabled,'stockStatus',coalesce(old.product_data->>'stockStatus',''),'stockQty',old.product_data->'stockQty'),
    jsonb_build_object('price',saved.price_ngn,'enabled',saved.enabled,'stockStatus',coalesce(saved.product_data->>'stockStatus','')),batch);
   done:=done||jsonb_build_array(jsonb_build_object('op','update','sku',saved.sku,'saved_at',saved.updated_at,
    'before',jsonb_build_object('price',old.price_ngn,'enabled',old.enabled,'stockStatus',coalesce(old.product_data->>'stockStatus',''),'stockQty',old.product_data->'stockQty')));
  else raise exception 'Unknown change type';end if;
 end loop;
 insert into shop_change_batches(id,actor_id,summary,source_text,ops) values(batch,p_actor,left(coalesce(p_summary,''),300),left(coalesce(p_source,''),4000),done);
 return jsonb_build_object('batch',batch,'count',jsonb_array_length(done),'changes',done);
end $$;

-- Undo one batch. A product changed again since the batch is left alone and reported; a created product that
-- already has orders is hidden instead of deleted, so order history stays intact.
create or replace function public.shop_admin_undo_batch(p_actor uuid,p_batch uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare b shop_change_batches%rowtype; op jsonb; cur checkout_inventory%rowtype; report jsonb:='[]'; result text;
begin
 if not exists(select 1 from auth.users u join shop_admins a on a.user_id=u.id where u.id=p_actor and u.email_confirmed_at is not null) then raise exception 'Administrator access required';end if;
 select * into b from shop_change_batches where id=p_batch for update;
 if not found then raise exception 'History entry not found';end if;
 if b.undone_at is not null then raise exception 'Already undone';end if;
 for op in select value from jsonb_array_elements(b.ops) with ordinality as t(value,n) order by n desc loop
  select * into cur from checkout_inventory where sku=op->>'sku' for update;
  if not found then result:='missing';
  elsif cur.updated_at<>(op->>'saved_at')::timestamptz then result:='changed_since';
  elsif op->>'op'='create' then
   if exists(select 1 from shop_order_items where sku=cur.sku) then update checkout_inventory set enabled=false,updated_at=clock_timestamp() where sku=cur.sku;result:='hidden_has_orders';
   else delete from checkout_inventory where sku=cur.sku;result:='removed';end if;
  else
   update checkout_inventory set price_ngn=nullif(op->'before'->>'price','')::bigint,enabled=(op->'before'->>'enabled')::boolean,
    product_data=case when coalesce(op->'before'->>'stockStatus','')='' then product_data-'stockStatus' else product_data||jsonb_build_object('stockStatus',op->'before'->>'stockStatus') end
     ||case when jsonb_typeof(op->'before'->'stockQty')='number' then jsonb_build_object('stockQty',op->'before'->'stockQty') else '{}'::jsonb end,
    updated_at=clock_timestamp() where sku=cur.sku;
   result:='restored';
  end if;
  if result in ('removed','restored','hidden_has_orders') then insert into shop_admin_audit(actor_id,sku,previous_value,new_value,batch_id) values(p_actor,op->>'sku',jsonb_build_object('undo_of',p_batch),jsonb_build_object('result',result),p_batch);end if;
  report:=report||jsonb_build_array(jsonb_build_object('sku',op->>'sku','result',result));
 end loop;
 update shop_change_batches set undone_at=now(),undo_report=report where id=p_batch;
 return jsonb_build_object('batch',p_batch,'report',report);
end $$;

revoke all on function public.shop_admin_apply_changes(uuid,text,text,jsonb),public.shop_admin_undo_batch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.shop_admin_apply_changes(uuid,text,text,jsonb),public.shop_admin_undo_batch(uuid,uuid) to service_role;
revoke all on table public.shop_change_batches from anon,authenticated;
grant select,insert,update on table public.shop_change_batches to service_role;
commit;
