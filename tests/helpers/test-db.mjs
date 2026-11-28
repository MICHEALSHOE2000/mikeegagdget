// A throw-away Postgres (PGlite, in memory) with the parts of the live schema the store tools touch.
// Used to test the SQL functions without going near the production database.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
export const ADMIN='ab1618a7-53ee-47e2-a4ca-bd633a645ea6';
export async function testDb(){
 const db=new PGlite();
 await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
  create table public.shop_admins(user_id uuid primary key);
  create table public.checkout_inventory(sku text primary key,price_ngn bigint check(price_ngn>0),stock integer not null default 0 check(stock>=0),enabled boolean not null default false,updated_at timestamptz not null default now(),product_data jsonb not null default '{}');
  create table public.shop_admin_audit(id bigint generated always as identity primary key,actor_id uuid not null,sku text not null,previous_value jsonb not null,new_value jsonb not null,created_at timestamptz not null default now());
  create table public.shop_order_items(id bigint generated always as identity,sku text not null);
  grant usage on schema public to service_role; grant select,insert,update,delete on all tables in schema public to service_role;
  insert into auth.users values('${ADMIN}','aderintomicheal6@gmail.com',now()),('00000000-0000-0000-0000-000000000001','stranger@example.com',now());
  insert into public.shop_admins values('${ADMIN}');`);
 await db.exec(readFileSync(new URL('../../supabase/migrations/20261128200000_store_assistant.sql',import.meta.url),'utf8'));
 return db;
}
export async function seed(db,rows){for(const r of rows)await db.query('insert into checkout_inventory(sku,price_ngn,enabled,product_data,updated_at) values($1,$2,$3,$4,$5)',[r.sku,r.price_ngn,r.enabled,r.product_data,r.updated_at||'2026-11-28T10:00:00Z']);}
// PostgREST-style rpc call as service_role, returning the function's JSON result.
export async function rpc(db,fn,args){
 await db.exec('set role service_role');
 try{const keys=Object.keys(args);const r=await db.query(`select public.${fn}(${keys.map((k,i)=>`${k}=>$${i+1}`).join(',')}) as out`,keys.map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k]));return r.rows[0].out;}
 finally{await db.exec('reset role');}
}
