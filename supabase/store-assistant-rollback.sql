-- Undo 20261128200000_store_assistant.sql. Products created by the assistant stay (delete them first if wanted).
begin;
drop function if exists public.shop_admin_apply_changes(uuid,text,text,jsonb);
drop function if exists public.shop_admin_undo_batch(uuid,uuid);
drop table if exists public.shop_change_batches;
alter table public.shop_admin_audit drop column if exists batch_id;
commit;
