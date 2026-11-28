import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,pickedOps,validateOps,buildProductData,parseAdd,readAmount,selectRows,grounded,summarise} from '../commerce/store-assistant.mjs';
import {MIKEE_CONFIG} from '../commerce/store-config.mjs';
import {testDb,seed,rpc,ADMIN} from './helpers/test-db.mjs';
import {assistantPost,planWithAi} from '../api/admin/_store-assistant.mjs';

const row=(sku,model,capacity,condition,price,enabled,extra={})=>({sku,price_ngn:price,enabled,updated_at:'2026-11-28T10:00:00+00:00',product_data:{model,slug:sku.split('|')[0],capacity,storage:capacity,condition,...extra}});
const inv=[
 row('iphone-11|64GB','iPhone 11','64GB','UK Used',225000,true,{brand:'Apple',category:'iphones'}),
 row('iphone-11|128GB','iPhone 11','128GB','UK Used',270000,true,{brand:'Apple',category:'iphones'}),
 row('iphone-11-pro|256GB','iPhone 11 Pro','256GB','UK Used',305000,true,{brand:'Apple',category:'iphones'}),
 row('iphone-15-pro-max|256GB','iPhone 15 Pro Max','256GB','UK Used',940000,true,{brand:'Apple',category:'iphones'}),
 row('iphone-15-pro-max|512GB','iPhone 15 Pro Max','512GB','UK Used',1060000,false,{brand:'Apple',category:'iphones'}),
 row('samsung-a15|Standard','Samsung Galaxy A15','Standard','UK Used',165000,true,{brand:'Samsung',category:'samsung'}),
 row('samsung-s23-ultra|256GB','Samsung Galaxy S23 Ultra','256GB','UK Used',700000,true,{brand:'Samsung',category:'samsung'}),
 row('samsung-s23|128GB','Samsung Galaxy S23','128GB','UK Used',360000,true,{brand:'Samsung',category:'samsung'}),
 row('jbl-flip-6|Standard','JBL Flip 6','Standard','Brand New',150000,true,{brand:'JBL',category:'speakers'}),
];
const run=t=>plan(t,inv);
const picked=t=>pickedOps(run(t));

test('reads amounts',()=>{
 assert.deepEqual(readAmount('10k'),{amount:10000});assert.deepEqual(readAmount('₦10,000'),{amount:10000});assert.deepEqual(readAmount('1.5m'),{amount:1500000});
 assert.deepEqual(readAmount('5%'),{percent:5});assert.deepEqual(readAmount('5 percent'),{percent:5});assert.equal(readAmount('95%'),null);
});
test('adds a product with storage and condition',()=>{
 const [i]=run('Add Tecno Spark 20 128GB Brand New for 135k');
 assert.equal(i.type,'add');assert.equal(i.name,'Tecno Spark 20');assert.equal(i.category,'Phones');assert.equal(i.brand,'Tecno');
 assert.deepEqual(picked('Add Tecno Spark 20 128GB Brand New for 135k'),[{op:'create',sku:'tecno-spark-20|128GB · Brand New',price:135000,enabled:true,product:{model:'Tecno Spark 20',brand:'Tecno',category:'phones',condition:'Brand New',attributes:{storage:'128GB',size:undefined,color:undefined}}}]);
});
test('adds non-phone products with the right category',()=>{
 const [bag]=run('Add black leather handbags for 35k');assert.equal(bag.name,'Black Leather Handbags');assert.equal(bag.category,'Bags');assert.equal(bag.changes.length,1);assert.equal(bag.changes[0].newPrice,35000);
 const [shoe]=run('Add Nike Air Force 1, sizes 40 to 45, for 65k');assert.equal(shoe.name,'Nike Air Force 1');assert.equal(shoe.category,'Shoes');
 assert.deepEqual(shoe.changes.map(c=>c.sku),['nike-air-force-1|Size 40','nike-air-force-1|Size 41','nike-air-force-1|Size 42','nike-air-force-1|Size 43','nike-air-force-1|Size 44','nike-air-force-1|Size 45']);
 const [g]=run('Add Gucci bag in black, brown and tan for 120k');assert.deepEqual(g.changes.map(c=>c.product.attributes.color),['Black','Brown','Tan']);
 const [c]=run('Add Ankara gown sizes S, M, L for 18,500 category: clothing');assert.equal(c.category,'Clothing');assert.equal(c.changes.length,3);assert.equal(c.changes[0].newPrice,18500);
});
test('numbers in names stay in names; prices need a clear signal',()=>{
 const p=parseAdd('Add Nokia 3310 for 25k');assert.deepEqual(p.prices,[25000]);assert.match(p.rest,/Nokia 3310/);
 const [i]=run('Add Nokia 3310 for 25');assert.equal(i.changes[0].newPrice,25000);assert.match(i.notes.join(),/Read “25” as ₦25,000/);
 const [n]=run('Add Infinix Hot 40i 4GB RAM 128GB 120k');assert.equal(n.name,'Infinix Hot 40i 4GB RAM');assert.equal(n.changes[0].sku,'infinix-hot-40i-4gb-ram|128GB');
 const [p2]=run('Add iPhone 16 Pro 128GB 900k, 256GB 1.05m');assert.deepEqual(p2.changes.map(c=>[c.sku,c.newPrice]),[['iphone-16-pro|128GB',900000],['iphone-16-pro|256GB',1050000]]);
});
test('adding never guesses: missing price, existing product, too many options',()=>{
 assert.match(run('Add Tecno Spark 20')[0].problem,/Add a price/);
 assert.match(run('Add Samsung A15 for 150k')[0].problem,/already sell Samsung Galaxy A15/);
 assert.match(run('Add shirt sizes 1 to 30 in black, white, blue for 5k')[0].problem,/versions/);
 assert.match(run('Add for 20k')[0].problem,/product name/);
});
test('a pasted supplier list after "Add these products"',()=>{
 const items=run('Add these products from my supplier:\nTecno Spark 20 128GB 135k\nItel A70 64GB for 75k\n- Redmi 13C 128GB ₦118,000');
 assert.deepEqual(items.map(i=>[i.type,i.name,i.changes[0]?.newPrice]),[['add','Tecno Spark 20',135000],['add','Itel A70',75000],['add','Redmi 13C',118000]]);
});
test('bulk price changes by amount and percentage',()=>{
 const [up]=run('Increase all iPhone prices by 10k');
 assert.deepEqual(up.changes.map(c=>[c.sku,c.newPrice,c.pick]),[['iphone-11|64GB',235000,true],['iphone-11|128GB',280000,true],['iphone-11-pro|256GB',315000,true],['iphone-15-pro-max|256GB',950000,true]]);
 assert.match(up.notes.join(),/1 hidden/);
 const [down]=run('Reduce all Samsung phones by 5%');assert.deepEqual(down.changes.map(c=>c.newPrice),[157000,665000,342000]);assert.match(down.notes.join(),/rounded/);
 const [jbl]=run('Reduce all JBL speakers by 5%');assert.equal(jbl.changes[0].newPrice,143000);
 const [add]=run('Add 5k to all S23 prices');assert.deepEqual(add.changes.map(c=>c.newPrice),[705000,365000]);
 assert.match(run('Increase all Nokia prices by 10k')[0].problem,/couldn’t find/);
});
test('stock: precise model, "all" family, back in stock, hide',()=>{
 assert.deepEqual(picked('iPhone 11 out of stock').map(o=>o.sku),['iphone-11|64GB','iphone-11|128GB']);
 assert.deepEqual(picked('Mark all iPhone 11 products as out of stock').map(o=>o.sku),['iphone-11|64GB','iphone-11|128GB','iphone-11-pro|256GB']);
 assert.deepEqual(picked('S23 Ultra sold out'),[{op:'update',sku:'samsung-s23-ultra|256GB',updatedAt:'2026-11-28T10:00:00+00:00',stockStatus:'out_of_stock'}]);
 assert.deepEqual(picked('Hide JBL Flip 6'),[{op:'update',sku:'jbl-flip-6|Standard',updatedAt:'2026-11-28T10:00:00+00:00',enabled:false}]);
 assert.deepEqual(picked('iPhone 11 128GB back in stock').map(o=>[o.sku,o.stockStatus]),[['iphone-11|128GB','in_stock']]);
});
test('single price changes still work, and mixed messages are split',()=>{
 const items=run('Change the price of iPhone 15 Pro Max 256GB to 950k\nS23 Ultra sold out\nAdd Itel A70 for 75k');
 assert.deepEqual(items.map(i=>i.type),['price','stock','add']);
 assert.deepEqual(pickedOps(items).map(o=>o.op+':'+o.sku),['update:iphone-15-pro-max|256GB','update:samsung-s23-ultra|256GB','create:itel-a70|Standard']);
 assert.equal(summarise(items),'Added 1 product, Changed 2 items');
});
test('selection is generic: brand, category and capacity filters',()=>{
 assert.equal(selectRows('Samsung',inv).rows.length,3);assert.equal(selectRows('speakers',inv).rows.length,1);assert.equal(selectRows('iPhone 256GB',inv).rows.length,2);
});
test('the server rebuilds products from whitelisted fields and rejects tampering',()=>{
 const d=buildProductData({model:'Black Leather Handbags',category:'bags',brand:'',attributes:{color:'Black',evil:'x'},image:'http://evil',price:1},'black-leather-handbags|Standard');
 assert.equal(d.dynamic,true);assert.equal(d.image,null);assert.deepEqual(d.attributes,{color:'Black'});assert.equal(d.category,'bags');
 assert.throws(()=>buildProductData({model:'Bag',category:'weapons'},'bag|Standard'),/category/);
 assert.throws(()=>buildProductData({model:'Bag',category:'bags'},'other-thing|Standard'),/does not match/);
 assert.throws(()=>validateOps([{op:'create',sku:'iphone-11|64GB',price:5000,product:{model:'iPhone 11',category:'iphones'}}],inv),/already exists/);
 assert.throws(()=>validateOps([{op:'update',sku:'nope|x',updatedAt:'x',price:5000}],inv),/no longer exists/);
 assert.throws(()=>validateOps([{op:'update',sku:'iphone-11|64GB',updatedAt:'x',price:5}],inv),/Invalid price/);
 assert.throws(()=>validateOps([{op:'delete',sku:'iphone-11|64GB'}],inv),/Unknown/);
 assert.throws(()=>validateOps([{op:'update',sku:'iphone-11|64GB',updatedAt:'x'}],inv),/Nothing to change/);
});
test('AI rewrites must be grounded in what the owner typed',()=>{
 assert.ok(grounded('the black handbag 35k','Add black handbag for 35k',inv));
 assert.ok(!grounded('the black handbag 35k','Add black handbag for 45k',inv),'invented price');
 assert.ok(!grounded('the black handbag 35k','Add gold watch for 35k',inv),'invented product words');
 assert.ok(grounded('push all the 11s up 10k','Increase iPhone 11 by 10k',inv),'catalogue names are allowed');
});
test('AI is used only for unclear lines, only when switched on, and only if grounded',async()=>{
 const calls=[];const client=reply=>({chat:{completions:{create:async r=>{calls.push(r);return {choices:[{message:{content:JSON.stringify({lines:reply})}}]};}}}});
 const env={MIKEE_AI_MODE:'openai',OPENAI_API_KEY:'k'},msg='abeg put the eleven 64 for 230k\nAdd Itel A70 for 75k';
 const off=await planWithAi(msg,inv,{client:client([]),env:{}});assert.equal(calls.length,0);assert.ok(off.items[0].unclear);
 const ok=await planWithAi(msg,inv,{client:client([{i:0,text:'iPhone 11 64GB 230k'}]),env});assert.equal(calls.length,1);assert.equal(JSON.parse(calls[0].messages[2].content).length,1);
 assert.equal(ok.items[0].changes[0].sku,'iphone-11|64GB');assert.equal(ok.items[0].changes[0].newPrice,230000);assert.ok(ok.items[0].ai);
 const bad=await planWithAi(msg,inv,{client:client([{i:0,text:'iPhone 11 64GB 250k'}]),env});assert.ok(bad.items[0].unclear,'an invented price is ignored');
});

// ---------- end to end against a real (throw-away) Postgres ----------
async function harness(){
 const pg=await testDb();await seed(pg,inv);
 const dbi=async(path,{method='GET',body}={})=>{
  if(path.startsWith('checkout_inventory?'))return (await pg.query(`select sku,price_ngn::int as price_ngn,enabled,product_data,to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') as updated_at from checkout_inventory order by sku`)).rows;
  if(path.startsWith('rpc/')){try{return await rpc(pg,path.slice(4),body);}catch(e){throw Error('db: '+e.message);}}
  throw Error('unexpected '+path);
 };
 return {pg,dbi};
}
const post=(h,body)=>assistantPost(body,{id:ADMIN},{dbi:h.dbi,planner:async(t,i)=>({items:plan(t,i)})});
test('end to end: plan → apply → history → undo, in one transaction',async()=>{
 const h=await harness();
 const [,{items}]=await post(h,{action:'assistant-plan',text:'Add Nike Air Force 1, sizes 40 to 42, for 65k\nIncrease all iPhone prices by 10k\nS23 Ultra sold out'});
 const [status,saved]=await post(h,{action:'assistant-apply',ops:pickedOps(items),summary:summarise(items),source:'test'});
 assert.equal(status,200,JSON.stringify(saved));assert.equal(saved.count,8);
 const q=async sql=>(await h.pg.query(sql)).rows;
 assert.deepEqual(await q(`select sku,price_ngn::int p,enabled,product_data->>'category' c,product_data->>'dynamic' d from checkout_inventory where sku like 'nike%' order by sku`),[
  {sku:'nike-air-force-1|Size 40',p:65000,enabled:true,c:'shoes',d:'true'},{sku:'nike-air-force-1|Size 41',p:65000,enabled:true,c:'shoes',d:'true'},{sku:'nike-air-force-1|Size 42',p:65000,enabled:true,c:'shoes',d:'true'}]);
 assert.deepEqual((await q(`select price_ngn::int p from checkout_inventory where sku='iphone-11|64GB'`))[0],{p:235000});
 assert.equal((await q(`select product_data->>'stockStatus' s from checkout_inventory where sku='samsung-s23-ultra|256GB'`))[0].s,'out_of_stock');
 assert.equal((await q('select count(*)::int n from shop_admin_audit where batch_id is not null'))[0].n,8);
 const [, undone]=await post(h,{action:'assistant-undo',batch:saved.batch});
 assert.equal(undone.report.length,8);assert.ok(undone.report.every(r=>['removed','restored'].includes(r.result)));
 assert.equal((await q(`select count(*)::int n from checkout_inventory where sku like 'nike%'`))[0].n,0);
 assert.deepEqual((await q(`select price_ngn::int p from checkout_inventory where sku='iphone-11|64GB'`))[0],{p:225000});
 assert.equal((await q(`select product_data->>'stockStatus' s from checkout_inventory where sku='samsung-s23-ultra|256GB'`))[0].s,null);
 assert.equal((await post(h,{action:'assistant-undo',batch:saved.batch}))[0],409,'cannot undo twice');
});
test('end to end: stale changes are refused and nothing is half-saved; undo leaves later edits alone',async()=>{
 const h=await harness();
 const [,{items}]=await post(h,{action:'assistant-plan',text:'Increase all iPhone prices by 10k'});
 await h.pg.query(`update checkout_inventory set price_ngn=230000,updated_at=now() where sku='iphone-11|64GB'`);
 const [st]=await post(h,{action:'assistant-apply',ops:pickedOps(items)});assert.equal(st,409);
 assert.equal((await h.pg.query(`select count(*)::int n from checkout_inventory where price_ngn=280000`)).rows[0].n,0,'no partial save');
 const [,fresh]=await post(h,{action:'assistant-plan',text:'Increase all iPhone prices by 10k'});const [,saved]=await post(h,{action:'assistant-apply',ops:pickedOps(fresh.items)});
 await h.pg.query(`update checkout_inventory set price_ngn=999000,updated_at=now() where sku='iphone-11|128GB'`);
 const [,u]=await post(h,{action:'assistant-undo',batch:saved.batch});
 assert.equal(u.report.find(r=>r.sku==='iphone-11|128GB').result,'changed_since');
 assert.equal((await h.pg.query(`select price_ngn::int p from checkout_inventory where sku='iphone-11|128GB'`)).rows[0].p,999000);
});
test('end to end: a created product that already has orders is hidden, not deleted, on undo',async()=>{
 const h=await harness();
 const [,{items}]=await post(h,{action:'assistant-plan',text:'Add Itel A70 for 75k'});const [,saved]=await post(h,{action:'assistant-apply',ops:pickedOps(items)});
 await h.pg.query(`insert into shop_order_items(sku) values('itel-a70|Standard')`);
 const [,u]=await post(h,{action:'assistant-undo',batch:saved.batch});assert.equal(u.report[0].result,'hidden_has_orders');
 assert.deepEqual((await h.pg.query(`select enabled from checkout_inventory where sku='itel-a70|Standard'`)).rows[0],{enabled:false});
});
test('the database refuses non-admins and bad operations on its own',async()=>{
 const h=await harness();
 await assert.rejects(rpc(h.pg,'shop_admin_apply_changes',{p_actor:'00000000-0000-0000-0000-000000000001',p_summary:'',p_source:'',p_ops:[{op:'update',sku:'iphone-11|64GB',updated_at:'2026-11-28T10:00:00Z',price:5000}]}),/Administrator/);
 await assert.rejects(rpc(h.pg,'shop_admin_apply_changes',{p_actor:ADMIN,p_summary:'',p_source:'',p_ops:[{op:'create',sku:'bad sku',price:5000,product_data:{}}]}),/Invalid product code/);
 await assert.rejects(rpc(h.pg,'shop_admin_apply_changes',{p_actor:ADMIN,p_summary:'',p_source:'',p_ops:[{op:'create',sku:'x-y|Standard',price:5000,product_data:{slug:'x-y',model:'X',category:'other'}}]}),/Incomplete/,'must be marked dynamic');
 await assert.rejects(rpc(h.pg,'shop_admin_apply_changes',{p_actor:ADMIN,p_summary:'',p_source:'',p_ops:[{op:'update',sku:'iphone-11|64GB',updated_at:'2026-11-28T10:00:00Z',price:50}]}),/Invalid price/);
 const fns=(await h.pg.query(`select proname,prosecdef from pg_proc where proname like 'shop_admin_%' order by 1`)).rows;assert.ok(fns.every(f=>f.prosecdef));
});

test('new products appear in the shop list and have a database-driven page',async()=>{
 const {mergeLiveCatalogue}=await import('../commerce/catalogue-live.mjs');const {itemOptions,pickVariant}=await import('../commerce/item-page.mjs');
 const live=[{sku:'iphone-11|64GB',slug:'iphone-11',price:225000,enabled:true,condition:'UK Used'},
  ...['40','41'].map(s=>({sku:`nike-air-force-1|Size ${s}`,slug:'nike-air-force-1',model:'Nike Air Force 1',brand:'Nike',category:'shoes',dynamic:true,price:65000,enabled:true,condition:'',attributes:{size:s}}))];
 const list=mergeLiveCatalogue([{slug:'iphone-11',model:'iPhone 11',variants:[]}],live);
 assert.equal(list.length,2);assert.equal(list[1].route,'/item/nike-air-force-1');assert.equal(list[1].variants.length,2);assert.equal(list[1].category,'shoes');
 const rows=live.slice(1);assert.deepEqual(itemOptions(rows),[{key:'size',label:'Size',values:['40','41']}]);assert.equal(pickVariant(rows,{size:'41'}).sku,'nike-air-force-1|Size 41');
 const {readFileSync}=await import('node:fs');const vercel=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.ok(vercel.rewrites.some(r=>r.source==='/item/:slug'&&r.destination==='/item/index.html'));
});

test('admin screen: six actions, check, apply, history and undo',async()=>{
 const {JSDOM}=await import('jsdom');const dom=new JSDOM('<div id="h"></div>');
 const g=globalThis,saved={document:g.document,window:g.window,confirm:g.confirm};g.document=dom.window.document;g.window=dom.window;g.confirm=()=>true;
 try{
  const {mountStoreAssistant}=await import('../assets/admin-assistant.mjs');
  const calls=[];let tabs=[];
  const api=async(path,o={})=>{const body=o.body&&JSON.parse(o.body);calls.push([path,body]);
   if(path.includes('kind=history'))return [{id:'b1',summary:'Added 1 product',created_at:'2026-11-28T18:00:00Z',ops:[{}],source_text:'Add Itel A70 for 75k'}];
   if(body?.action==='assistant-plan')return {items:plan(body.text,inv)};
   if(body?.action==='assistant-apply')return {batch:'b2',count:body.ops.length};
   if(body?.action==='assistant-undo')return {report:[{sku:'x',result:'restored'}]};};
  const host=dom.window.document.getElementById('h');
  const ui=mountStoreAssistant({host,api,message:()=>{},openTab:t=>tabs.push(t),getOrders:()=>[{status:'paid',amount_ngn:300000,created_at:new Date().toISOString()}],reload:()=>{}});
  assert.equal(host.querySelectorAll('[data-as-action]').length,6);
  host.querySelector('[data-as-action="orders"]').click();host.querySelector('[data-as-action="photos"]').click();assert.deepEqual(tabs,['orders','photos']);
  host.querySelector('[data-as-action="sales"]').click();assert.match(host.textContent,/₦300,000/);
  host.querySelector('[data-as-action="add"]').click();assert.equal(host.querySelector('#adm-as-text').value,'Add ');
  host.querySelector('#adm-as-text').value='Add Nike Air Force 1, sizes 40 to 45, for 65k\nIncrease all iPhone prices by 10k\nAdd Samsung A15 for 150k';
  host.querySelector('[data-as-check]').click();await new Promise(r=>setTimeout(r,10));
  assert.match(host.textContent,/Apply 10 changes/);assert.match(host.textContent,/already sell/);
  host.querySelector('[data-as-none="1"]').click();assert.match(host.textContent,/Apply 6 changes/);
  host.querySelector('[data-as-apply]').click();await new Promise(r=>setTimeout(r,10));
  const applied=calls.find(c=>c[1]?.action==='assistant-apply')[1];assert.equal(applied.ops.length,6);assert.ok(applied.ops.every(o=>o.op==='create'));assert.equal(applied.summary,'Added 1 product');
  assert.match(host.textContent,/6 changes are live/);assert.match(host.innerHTML,/\/item\/nike-air-force-1/);
  host.querySelector('[data-as-undo="b2"]').click();await new Promise(r=>setTimeout(r,10));assert.match(host.textContent,/1 change undone/);
  await ui.load();assert.match(host.textContent,/Added 1 product/);assert.ok(host.querySelector('[data-as-undo="b1"]'));
 }finally{Object.assign(g,saved);}
});

test('photos: what the owner types picks the product, colours of new products are understood',async()=>{
 const {suggestMatch,variantsForPhoto}=await import('../commerce/image-match.mjs');
 const {JSDOM}=await import('jsdom');const dom=new JSDOM('');const g=globalThis,keep={document:g.document,window:g.window};g.document=dom.window.document;g.window=dom.window;
 try{
  const {productsFrom}=await import('../assets/admin-images.mjs');
  const rows=[...['Black','White'].map(c=>({sku:`nike-air-force-1|Size 40 · ${c}`,product_data:{slug:'nike-air-force-1',model:'Nike Air Force 1',category:'shoes',storage:`Size 40 · ${c}`,capacity:`Size 40 · ${c}`,attributes:{size:'40',color:c},dynamic:true}})),
   {sku:'iphone-11|64GB',product_data:{slug:'iphone-11',model:'iPhone 11',category:'iphones',storage:'64GB',capacity:'64GB',colors:['Black']}}];
  const products=productsFrom(rows);const nike=products.find(p=>p.slug==='nike-air-force-1');assert.deepEqual(nike.colors,['Black','White']);
  const s=suggestMatch({filename:'Nike Air Force 1 white IMG_2041.jpg',colours:[]},products);assert.equal(s.slug,'nike-air-force-1');assert.equal(s.color,'White');
  assert.deepEqual(variantsForPhoto(nike,'White'),['nike-air-force-1|Size 40 · White']);
  const none=suggestMatch({filename:'IMG_2041.jpg',colours:[]},products);assert.equal(none.slug,'','a bare camera file name is not matched');
 }finally{Object.assign(g,keep);}
});
