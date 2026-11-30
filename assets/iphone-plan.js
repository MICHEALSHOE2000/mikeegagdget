import {calculate,ngn,schedule,eligible,today} from '../commerce/iphone-plan.mjs';
import {escape as esc} from './storefront-ui.mjs';
export {esc,ngn,schedule,today};
export const endpoint='/api/shop/settings?op=iphone-plan';
export async function read(url,options){const r=await fetch(url,options);const data=await r.json();if(!r.ok)throw Error(data.error||'Please try again.');return data;}
export const config=()=>read(endpoint);
export const quote=(sku,months,frequency)=>read(endpoint+'&'+new URLSearchParams({action:'quote',sku,months,frequency}));
export const terms=s=>({months:Math.max(...s.durations),frequency:s.frequencies.includes('weekly')?'weekly':'monthly'});
export function style(){if(!document.querySelector('link[href="/assets/iphone-plan.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='/assets/iphone-plan.css';document.head.append(l);}}
export function device(d){return '<div class="plan-device">'+(d.image?'<img src="'+esc(d.image)+'" alt="">':'')+'<div><strong>'+esc(d.model)+'</strong><small>'+[d.capacity||d.storage,d.condition,d.color].filter(Boolean).map(esc).join(' · ')+'</small><small>'+ngn(d.price*100)+'</small></div></div>';}
export function breakdown(q){const rows=[['Device price',ngn(q.price)],['Initial deposit',ngn(q.deposit)],['Financed balance',ngn(q.balance)],['Flat monthly interest',q.rate_bps/100+'%'],['Interest charge',ngn(q.interest)],['Repayments',q.count],['Regular payment',ngn(q.regular)],['Final payment',ngn(q.last)],['Final payment reduction',ngn(q.adjustment)],['Total instalments',ngn(q.repayable)],['Total including deposit',ngn(q.total)]];return '<dl class="plan-dl">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';}
export function dateList(rows){return rows.map(r=>'<div class="plan-due"><span>'+new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(r.due+'T00:00:00Z'))+'</span><strong>'+ngn(r.expected)+'</strong></div>').join('');}
const requirements='<ul class="plan-req"><li>Your 11-digit NIN and a bank statement covering the last three months</li><li>Verification and pickup in Computer Village, Ikeja</li></ul>';
let settingsPromise,lastRender=0;
export async function teaser(panel,product,v,color){
 const generation=++lastRender;panel.querySelector('.plan-teaser')?.remove();
 if(!v)return;
 try{const s=await(settingsPromise??=config());if(!s.enabled||generation!==lastRender)return;
 const sku=product.slug+'|'+v.storage,{months,frequency}=terms(s);
 const data=await quote(sku,months,frequency);if(generation!==lastRender||data.device.price!==v.price)return;
 style();document.body.classList.add('plan-store-page');const button=document.createElement('button');button.type='button';button.className='plan-teaser';
 button.innerHTML='Or pay '+ngn(data.quote.deposit)+' at the store + from '+ngn(data.quote.regular)+'/'+(frequency==='weekly'?'week':'month')+'<small>'+s.deposit_bps/100+'% upfront · Apply online, finish in Ikeja ›</small>';
 panel.querySelector('.price-display')?.after(button);
 button.onclick=()=>calculator(button,s,{...data.device,color},months,frequency);
 }catch{/* The existing purchase controls remain available when quotes are offline. */}
}
export function calculator(opener,s,d,months,frequency){
 style();const dialog=document.createElement('dialog');dialog.className='plan-sheet';dialog.setAttribute('aria-labelledby','plan-title');
 dialog.innerHTML='<button class="plan-x" aria-label="Close calculator">×</button><h2 id="plan-title">In-store iPhone Plan</h2>'+device(d)+'<div class="plan-amount">Deposit due in store after approval<strong class="plan-value" data-deposit></strong></div><span>Repayment duration</span><div class="plan-choices" data-months></div><span>Payment frequency</span><div class="plan-choices" data-frequency></div><div aria-live="polite"><strong class="plan-value" data-period></strong><small data-count></small></div><details><summary>See repayment breakdown</summary><div data-breakdown></div></details>'+requirements+'<a class="plan-primary" data-apply>Start application online</a><small class="plan-note">Visit our Ikeja store for verification and pickup. Interest applies.</small>';
 document.body.append(dialog);
 function choices(key,values,format,select){const group=dialog.querySelector('[data-'+key+']');for(const value of values){const b=document.createElement('button');b.type='button';b.textContent=format(value);b.dataset.val=String(value);b.onclick=()=>{select(value);render();};group.append(b);}}
 choices('months',s.durations,n=>n+' month'+(n===1?'':'s'),n=>months=n);choices('frequency',s.frequencies,x=>x[0].toUpperCase()+x.slice(1),x=>frequency=x);
 function render(){const q=calculate(d.price,s,months,frequency);for(const [key,val] of [['months',months],['frequency',frequency]])for(const b of dialog.querySelectorAll('[data-'+key+'] button'))b.setAttribute('aria-pressed',String(b.dataset.val===String(val)));
 dialog.querySelector('[data-deposit]').textContent=ngn(q.deposit);dialog.querySelector('[data-period]').textContent=ngn(q.regular)+' / '+(frequency==='weekly'?'week':'month');dialog.querySelector('[data-count]').textContent=q.count+' payments'+(q.last!==q.regular?' · final payment '+ngn(q.last):'');dialog.querySelector('[data-breakdown]').innerHTML=breakdown(q);
 dialog.querySelector('[data-apply]').href='/financing/apply/?'+new URLSearchParams({sku:d.sku,months,frequency,color:d.color||''});}
 render();dialog.querySelector('.plan-x').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}};
 dialog.onclose=()=>{document.documentElement.classList.remove('plan-lock');dialog.remove();opener?.focus();};dialog.showModal();document.documentElement.classList.add('plan-lock');
}
async function selectedPhone(root, variant, color, settings){
 const provider = root.querySelector('[data-credit-direct]');
 if(!provider || !eligible(variant,settings))return;
 const {months,frequency}=terms(settings);
 const {device:phone,quote:amounts}=await quote(variant.sku,months,frequency);
 phone.color=color;
 const percent=amounts.deposit_bps/100;
 const section=document.createElement('section');
 section.className='plan-ui plan-hub plan-selected';
 section.innerHTML=`<h1>Pay Small Small</h1>
 ${device(phone)}
 <div class="plan-grid">
  <article class="plan-card"><h2>Credit Direct · All phones</h2>
   <p>Check your credit limit on Credit Direct’s website, then return here to continue with this phone.</p>
   <p><a class="plan-primary" href="https://www.creditdirect.ng/know-your-limit" target="_blank" rel="noopener noreferrer">Check my Credit Direct limit ↗</a></p><div data-online></div>
  </article>
  <article class="plan-card"><h2>EasyBuy · ${percent}% down payment</h2>
   <p>No credit limit check is required. Start online with your 11-digit NIN. You’ll also need a bank statement covering the last three months.</p>
   <p>You must visit our Computer Village store in Ikeja for final verification. Once approved, pay <strong>${ngn(amounts.deposit)}</strong> at the store and collect your ${esc(phone.model)}.</p>
   <button class="plan-primary" type="button" data-instore>View plan &amp; apply online</button>
  </article>
 </div>`;
 const online=section.querySelector('[data-online]');
 online.append(provider,root.querySelector('[data-financing-message]'));
 section.querySelector('[data-instore]').onclick=e=>calculator(e.currentTarget,settings,phone,months,frequency);
 for(const el of root.children)el.hidden=true;
 style();document.body.classList.add('plan-store-page');root.prepend(section);
}
export async function hub(data){
 const s=await config();if(!s.enabled)return;
 const root=document.getElementById('financing-selection')?.closest('main');if(!root)return;
 const query=new URLSearchParams(location.search);
 const sku=query.get('sku')||query.get('phone');
 if(sku){const variant=data.find(v=>v.sku===sku);if(variant)await selectedPhone(root,variant,query.get('color')||'',s);return;}
 const list=data.filter(v=>eligible(v,s));const first=list.find(v=>v.slug==='iphone-13')||list[0];
 style();document.body.classList.add('plan-store-page');const section=document.createElement('section');section.className='plan-ui plan-hub';const old=[...root.children];root.prepend(section);
 for(const el of old){el.hidden=true;}
 if(query.get('plan')==='easybuy'){
  section.innerHTML='<h1>EasyBuy for iPhones</h1><p><strong>'+s.deposit_bps/100+'% down payment. No credit limit check.</strong></p><p>Start online. Bring your 11-digit NIN and a bank statement covering the last three months to our Computer Village store in Ikeja for final verification. Pay the deposit after approval and collect your iPhone in store.</p><label>Choose your iPhone<select data-model></select></label><label>Choose your variant<select data-variant></select></label><p data-feedback role="status"></p><button type="button" class="plan-primary">See my EasyBuy payments</button>';
  const models=section.querySelector('[data-model]'),variants=section.querySelector('[data-variant]'),button=section.querySelector('button'),feedback=section.querySelector('[data-feedback]');
  for(const [slug,name] of new Map(list.map(v=>[v.slug,v.model])))models.add(new Option(name,slug));
  const refresh=()=>{variants.replaceChildren();for(const v of list.filter(v=>v.slug===models.value))variants.add(new Option([v.storage,v.condition].filter(Boolean).join(' · ')+' — '+ngn(v.price*100),v.sku));button.disabled=!variants.value;};
  models.onchange=refresh;refresh();if(!list.length)feedback.textContent='No eligible iPhones are currently available.';
  button.onclick=async()=>{const sku=variants.value,t=terms(s);button.disabled=true;try{const result=await quote(sku,t.months,t.frequency);if(sku===variants.value)calculator(button,s,result.device,t.months,t.frequency);}catch{feedback.textContent='The price could not be confirmed. Please try again.';}finally{button.disabled=!variants.value;}};
  return;
 }
 const selectedSlot='<a class="plan-primary" target="_blank" rel="noopener noreferrer" href="https://www.creditdirect.ng/know-your-limit">Check my Credit Direct limit ↗</a><a class="plan-secondary" href="/?method=easy#products">Choose a phone for Credit Direct</a>';
 section.innerHTML='<h1>Your next phone. Your way.</h1><p>Choose a flexible payment option that works for you.</p><div class="plan-grid"><article class="plan-card">'+(first?.image?'<img alt="" src="'+esc(first.image)+'">':'')+'<h2>EasyBuy for iPhones</h2><p>No credit limit check. Pay '+s.deposit_bps/100+'% upfront on an eligible iPhone. Spread the balance over '+s.durations.map(n=>n+' month'+(n===1?'':'s')).join(', ').replace(/, ([^,]+)$/,' or $1')+'.</p><p>'+s.frequencies.map(esc).join(' or ')+' payments. Apply online, then visit our Ikeja store for final verification and pickup.</p><small class="plan-note">Subject to verification and approval.</small><a class="plan-primary" href="/financing/?plan=easybuy">Choose an iPhone for EasyBuy</a></article><article class="plan-card"><div class="plan-brand">Credit Direct</div><h2>Pay Small Small</h2><p>Available for all phones. Check your credit limit on Credit Direct’s website before checkout.</p>'+selectedSlot+'</article></div><h2>How the in-store plan works</h2><ol class="plan-steps"><li><strong>Choose and apply</strong><p>Choose your iPhone and start your application online.</p></li><li><strong>Visit our store</strong><p>Bring your documents for verification and pay the deposit after approval.</p></li><li><strong>Collect and repay</strong><p>Collect your phone and follow your agreed dates.</p></li></ol><h2>What to bring</h2>'+requirements+'<p>Bring your approved initial payment.</p><h2>Frequently asked questions</h2>'+[
 ['Who can apply?','Customers choosing an eligible iPhone who can complete verification in Ikeja.'],
 ['Can I buy a Samsung or Google Pixel on instalments?','Yes. Choose Pay Small Small with Credit Direct. Its own terms apply.'],
 ['Can I collect immediately?','Collection follows verification, approval and deposit confirmation.'],
 ['Can I choose weekly or monthly payments?','The calculator shows the frequencies available for your plan.'],
 ['How is interest calculated?','Interest is '+s.rate_bps/100+'% per month on the financed balance. The final payment absorbs rounding.'],
 ['Can my iPhone be delivered?','This in-store plan requires pickup in Ikeja.']
 ].map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')+'<h2 id="plan-phones">Eligible iPhones</h2><div data-phones class="plan-actions"></div>';
 const seen=new Set();for(const v of list){if(seen.has(v.slug))continue;seen.add(v.slug);const a=document.createElement('a');a.className='plan-secondary';a.href='/'+encodeURIComponent(v.slug)+'/?'+new URLSearchParams({sku:v.sku});a.textContent=v.model;section.querySelector('[data-phones]').append(a);}
 if(!list.length)section.querySelector('[data-phones]').textContent='No eligible variants are currently available.';
}
// Internal content awaiting owner approval: early repayment and missed-payment rules.
