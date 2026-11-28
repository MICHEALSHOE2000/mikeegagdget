// Admin → Store Assistant: one big box ("type it like a WhatsApp message") and six simple actions.
// The server proposes changes; the owner ticks what's right; Apply saves them as one history entry that can be undone.
import {escape,money} from './storefront-ui.mjs';
import {pickedOps,summarise} from '../commerce/store-assistant.mjs';

const ACTIONS=[
 {id:'add',icon:'＋',label:'Add products',examples:['Add Samsung A26 128GB Brand New for 280k','Add black leather handbags for 35k','Add Nike Air Force 1, sizes 40 to 45, for 65k','Add these products:\nTecno Spark 20 128GB 135k\nItel A70 64GB 75k']},
 {id:'prices',icon:'₦',label:'Change prices',examples:['iPhone 15 Pro Max 256GB 950k','Increase all iPhone prices by 10k','Reduce all Samsung phones by 5%']},
 {id:'photos',icon:'📷',label:'Upload pictures'},
 {id:'stock',icon:'▦',label:'Manage stock',examples:['Mark iPhone 11 as out of stock','S23 Ultra back in stock','Hide JBL Flip 6']},
 {id:'orders',icon:'🧾',label:'View orders'},
 {id:'sales',icon:'📈',label:'View sales'},
];
const price=v=>v==null?'No price':money(v);
const STOCK={out_of_stock:'Out of stock',in_stock:'In stock','':''};
const when=d=>{try{return new Date(d).toLocaleString('en-NG',{timeZone:'Africa/Lagos',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});}catch{return '';}};

export function mountStoreAssistant({host,api,message,reload,openTab,getOrders}){
 if(!host)return {load(){}};
 host.innerHTML=`<section class="adm-as" aria-labelledby="adm-as-label">
  <label id="adm-as-label" class="adm-as-label" for="adm-as-text">What would you like to do?</label>
  <textarea id="adm-as-text" class="adm-as-text" rows="4" maxlength="8000" placeholder="Type it like a WhatsApp message, e.g.&#10;Add Nike Air Force 1, sizes 40 to 45, for 65k&#10;Increase all iPhone prices by 10k"></textarea>
  <div class="adm-as-row"><button type="button" class="btn btn-primary adm-big" data-as-check>Check</button><button type="button" class="btn btn-outline adm-as-mic" data-as-mic hidden aria-pressed="false">🎤 Speak</button></div>
  <div class="adm-as-actions">${ACTIONS.map(a=>`<button type="button" class="adm-as-action" data-as-action="${a.id}"><span aria-hidden="true">${a.icon}</span>${escape(a.label)}</button>`).join('')}</div>
  <div data-as-help></div><div data-as-results></div>
  <details class="adm-as-history" data-as-history-box><summary>Recent changes</summary><div data-as-history><p class="adm-muted">Loading…</p></div></details>
 </section>`;
 const box=host.querySelector('#adm-as-text'),help=host.querySelector('[data-as-help]'),out=host.querySelector('[data-as-results]'),hist=host.querySelector('[data-as-history]');
 let items=[],source='',open=new Set(),last=null;

 const insert=t=>{box.value=(box.value.trim()?box.value.trim()+'\n':'')+t;box.focus();};
 function showHelp(a){help.innerHTML=a?.examples?`<div class="adm-as-help"><p>Tap an example, or type your own:</p>${a.examples.map(x=>`<button type="button" class="adm-q-chip" data-as-example="${escape(x)}">${escape(x).replace(/\n/g,' ⏎ ')}</button>`).join('')}</div>`:'';}
 function sales(){
  const paid=(getOrders?.()||[]).filter(o=>o.status==='paid'),now=Date.now(),sum=(days)=>{const l=paid.filter(o=>now-new Date(o.created_at).getTime()<days*864e5);return [l.length,l.reduce((s,o)=>s+Number(o.amount_ngn||0),0)];};
  const rows=[['Today',...sum(1)],['Last 7 days',...sum(7)],['Last 30 days',...sum(30)]];
  help.innerHTML=`<div class="adm-as-help"><h3>Sales (paid orders)</h3><table class="adm-as-sales"><tbody>${rows.map(([l,n,t])=>`<tr><th>${l}</th><td>${n} order${n===1?'':'s'}</td><td><strong>${money(t)}</strong></td></tr>`).join('')}</tbody></table>${paid.length?'':'<p class="adm-muted">No paid orders yet. Orders paid by card, transfer or Pay Small Small appear here.</p>'}</div>`;
 }

 function change(c,i,j){
  const disabled=c.blocked||c.same,tags=[];
  if(c.kind==='create')tags.push('<span class="adm-q-tag is-ok">New</span>');
  if(c.newEnabled!==c.oldEnabled&&c.kind!=='create')tags.push(c.newEnabled?'<span class="adm-q-tag is-ok">Will show</span>':'<span class="adm-q-tag is-off">Will be hidden</span>');
  if(c.newStock!==c.oldStock&&c.newStock)tags.push(`<span class="adm-q-tag ${c.newStock==='out_of_stock'?'is-off':'is-ok'}">${STOCK[c.newStock]}</span>`);
  const p=c.kind==='create'?`<strong>${escape(price(c.newPrice))}</strong>`:c.newPrice!==c.oldPrice?`${escape(price(c.oldPrice))} → <strong>${escape(price(c.newPrice))}</strong>`:escape(price(c.oldPrice));
  return `<label class="adm-q-change${c.warn.length?' is-warn':''}${disabled?' is-disabled':''}"><input type="checkbox" data-as-pick="${i}:${j}"${c.pick?' checked':''}${disabled?' disabled':''}>
   <span class="adm-q-body"><span class="adm-q-name">${escape(c.label)}</span><span class="adm-q-price">${p} ${tags.join(' ')}</span>${c.same?'<span class="adm-q-note">Already like this</span>':''}${c.warn.map(w=>`<span class="adm-q-warn">⚠ ${escape(w)}</span>`).join('')}</span></label>`;
 }
 function card(it,i){
  const list=it.changes||[],many=list.length>6&&!open.has(i),shown=many?list.slice(0,5):list,live=list.filter(c=>!c.blocked&&!c.same);
  return `<article class="adm-q-item${it.problem?' is-problem':''}"><p class="adm-q-said">“${escape(it.text)}”${it.ai?' <span class="adm-q-tag">read by AI</span>':''}</p>
   ${it.summary&&!it.problem?`<p class="adm-as-summary">${escape(it.summary)}</p>`:''}${it.problem?`<p class="adm-q-problem">${escape(it.problem)}</p>`:''}${it.question?`<p class="adm-q-ask">${escape(it.question)}</p>`:''}
   ${(it.notes||[]).map(n=>`<p class="adm-q-note">${escape(n)}</p>`).join('')}
   ${live.length>1?`<p class="adm-as-tools"><button type="button" class="adm-q-chip" data-as-all="${i}">Tick all</button><button type="button" class="adm-q-chip" data-as-none="${i}">Untick all</button></p>`:''}
   ${shown.map((c,j)=>change(c,i,j)).join('')}${many?`<button type="button" class="adm-ghost" data-as-more="${i}">Show all ${list.length}</button>`:''}</article>`;
 }
 const ticked=()=>items.flatMap(it=>(it.changes||[]).filter(c=>c.pick&&!c.blocked&&!c.same));
 function render(){
  const n=ticked().length,problems=items.filter(i=>i.problem).length;
  out.innerHTML=items.length?`<h2 class="adm-q-h">Check these changes</h2>${items.map(card).join('')}
   <div class="adm-q-bar"><p>${n?`<strong>${n} change${n>1?'s':''}</strong> ticked`:'Tick the changes you want'}${problems?` · ${problems} line${problems>1?'s':''} need${problems>1?'':'s'} fixing`:''}</p>
   <button type="button" class="btn btn-primary adm-big" data-as-apply${n?'':' disabled'}>Apply ${n||''} change${n===1?'':'s'}</button><button type="button" class="adm-ghost" data-as-clear>Start again</button></div>`:'';
 }

 async function check(){
  const text=box.value.trim();if(!text)return message('Type what you want to do first.','error');
  const b=host.querySelector('[data-as-check]');b.disabled=true;b.textContent='Reading…';
  try{const r=await api('/api/admin/manage',{method:'POST',body:JSON.stringify({action:'assistant-plan',text})});items=r.items||[];source=text;open=new Set();render();out.scrollIntoView?.({behavior:'smooth',block:'start'});}
  catch(e){message(e.message||'Could not read your message.','error');}
  finally{b.disabled=false;b.textContent='Check';}
 }
 async function apply(){
  const ops=pickedOps(items);if(!ops.length)return;
  const warned=ticked().filter(c=>c.warn.length).length;if(warned&&!confirm(`${warned} change${warned>1?'s are':' is'} marked ⚠. Apply anyway?`))return;
  const b=out.querySelector('[data-as-apply]');b.disabled=true;b.textContent='Saving…';
  try{
   const r=await api('/api/admin/manage',{method:'POST',body:JSON.stringify({action:'assistant-apply',ops,summary:summarise(items),source})});
   const created=[...new Set(ops.filter(o=>o.op==='create').map(o=>o.sku.split('|')[0]))];
   last={batch:r.batch,count:r.count};items=[];box.value='';
   out.innerHTML=`<div class="adm-box adm-q-done"><h2>✓ ${r.count} change${r.count===1?' is':'s are'} live</h2>
    ${created.length?`<p>New product page${created.length>1?'s':''}: ${created.map(s=>`<a href="/item/${encodeURIComponent(s)}" target="_blank" rel="noopener">/item/${escape(s)}</a>`).join(', ')}</p>`:''}
    <button type="button" class="btn btn-outline adm-big" data-as-undo="${escape(r.batch)}">Undo these changes</button><button type="button" class="adm-ghost" data-as-clear>Make more changes</button></div>`;
   message(`${r.count} change${r.count===1?'':'s'} saved.`);reload?.();loadHistory();
  }catch(e){message(e.message||'Nothing was saved.','error');b.disabled=false;b.textContent='Apply';}
 }
 async function undo(batch,button){
  if(button){button.disabled=true;button.textContent='Undoing…';}
  try{const r=await api('/api/admin/manage',{method:'POST',body:JSON.stringify({action:'assistant-undo',batch})});
   const done=r.report.filter(x=>x.result!=='changed_since'&&x.result!=='missing').length,kept=r.report.length-done;
   message(`Undone: ${done} change${done===1?'':'s'}.${kept?` ${kept} left as they are because they were changed again later.`:''}`);
   if(last?.batch===batch)out.innerHTML=`<div class="adm-box adm-q-done"><h2>↩ ${done} change${done===1?'':'s'} undone</h2>${kept?`<p class="adm-q-note">${kept} were changed again after this, so they were left as they are now.</p>`:''}<button type="button" class="adm-ghost" data-as-clear>Make more changes</button></div>`;
   reload?.();loadHistory();
  }catch(e){message(e.message||'Could not undo.','error');if(button){button.disabled=false;button.textContent='Undo';}}
 }
 async function loadHistory(){
  try{const rows=await api('/api/admin/manage?kind=history');
   hist.innerHTML=rows.length?`<ul class="adm-as-hist">${rows.map(r=>`<li><div><strong>${escape(r.summary||'Changes')}</strong><small>${escape(when(r.created_at))} · ${Array.isArray(r.ops)?r.ops.length:0} item${r.ops?.length===1?'':'s'}${r.undone_at?' · undone':''}</small>${r.source_text?`<small class="adm-as-src">“${escape(r.source_text.slice(0,140))}${r.source_text.length>140?'…':''}”</small>`:''}</div>${r.undone_at?'':`<button type="button" class="adm-ghost" data-as-undo="${escape(r.id)}">Undo</button>`}</li>`).join('')}</ul>`:'<p class="adm-muted">No changes yet.</p>';}
  catch{hist.innerHTML='<p class="adm-muted">History isn’t available yet.</p>';}
 }

 host.addEventListener('click',e=>{
  const a=e.target.closest('[data-as-action]');if(a){const act=ACTIONS.find(x=>x.id===a.dataset.asAction);
   if(act.id==='orders')return openTab?.('orders');if(act.id==='photos'){openTab?.('photos');setTimeout(()=>globalThis.document?.getElementById('mg-photo-hint')?.focus(),300);return;}if(act.id==='sales')return sales();
   showHelp(act);if(act.id==='add'&&!box.value.trim()){box.value='Add ';box.focus();}return;}
  const ex=e.target.closest('[data-as-example]');if(ex)return insert(ex.dataset.asExample);
  if(e.target.closest('[data-as-check]'))return check();
  if(e.target.closest('[data-as-apply]'))return apply();
  const u=e.target.closest('[data-as-undo]');if(u){if(!confirm('Undo these changes?'))return;return undo(u.dataset.asUndo,u);}
  if(e.target.closest('[data-as-clear]')){items=[];out.innerHTML='';box.focus();return;}
  const all=e.target.closest('[data-as-all],[data-as-none]');if(all){const i=Number(all.dataset.asAll??all.dataset.asNone),on=all.hasAttribute('data-as-all');for(const c of items[i]?.changes||[])if(!c.blocked&&!c.same)c.pick=on;render();return;}
  const more=e.target.closest('[data-as-more]');if(more){open.add(Number(more.dataset.asMore));render();}
 });
 host.addEventListener('change',e=>{const p=e.target.closest('[data-as-pick]');if(!p)return;const [i,j]=p.dataset.asPick.split(':').map(Number);const c=items[i]?.changes?.[j];if(c){c.pick=p.checked;render();}});
 host.querySelector('[data-as-history-box]').addEventListener('toggle',e=>{if(e.target.open)loadHistory();});

 const Speech=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition,mic=host.querySelector('[data-as-mic]');
 if(Speech&&mic){mic.hidden=false;let rec=null;mic.addEventListener('click',()=>{if(rec){rec.stop();return;}rec=new Speech();rec.lang='en-NG';rec.interimResults=false;
  rec.onresult=ev=>{const said=[...ev.results].map(r=>r[0].transcript).join(' ').trim();if(said)insert(said);};
  rec.onend=()=>{rec=null;mic.textContent='🎤 Speak';mic.setAttribute('aria-pressed','false');};rec.onerror=()=>message('Could not hear that. Try again or type it.','error');
  mic.textContent='■ Stop';mic.setAttribute('aria-pressed','true');rec.start();});}
 return {load:loadHistory};
}
