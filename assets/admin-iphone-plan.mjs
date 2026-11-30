import {esc,ngn,today,breakdown,dateList,device,schedule,style,terms} from './iphone-plan.js';
import {calculate,defaults,settingsValid,validDate} from '../commerce/iphone-plan.mjs';
const path='/api/admin/settings?op=iphone-plan&action=';
const states=['New','Verified','Approved','Collected','Paying','Completed','Declined','Overdue'];
function next(a){return [...a.schedule].sort((x,y)=>x.seq-y.seq).find(x=>x.expected>x.received);}
function status(a){const due=next(a);return ['Collected','Paying'].includes(a.status)&&due&&due.due<today()?'Overdue':a.status;}
const btn=(v,text)=>'<button class="plan-secondary" type="button" data-action="'+v+'">'+text+'</button>';
const dl=rows=>'<dl class="plan-dl">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
function demoData(){const q=calculate(1098000,defaults,2,'weekly');return ['Ada Sample','Tunde Sample','Chidi Sample'].map((full_name,i)=>{
 const visit=i?'2026-11-01':today();return {id:'sample-'+i,reference:['MGP-DE0123','MGP-ACE123','MGP-FED456'][i],full_name,phone:'+2348000000000',last4:i?'0000':null,hasStatement:false,status:['New','Paying','Approved'][i],deposit_received:i===1,visit,agreed_on:i?visit:null,device:{model:'iPhone 13',capacity:'128GB',condition:'UK Used',color:'Blue',image:'/images/store/13-1-720.webp',price:1098000},quote:q,schedule:i?schedule(q,visit).map(r=>({...r,received:0})):[],payments:[],proposed:schedule(q,visit)};});}
export async function mountPlanAdmin(root,api,demo=false){
 style();root.classList.add('plan-ui');let data=[],settings={...defaults,enabled:true},filter='',search='',view='list',current,receipt=null;
 const request=async(action,body,id)=>api(path+action+(id?'&id='+encodeURIComponent(id):''),body?{method:'POST',body:JSON.stringify(body)}:{});
 const head=(title)=>'<h1>'+title+'</h1>'+(demo?'<small class="plan-note">Preview · sample records only</small>':'')+'<p class="plan-error" role="alert"></p>';
 const err=e=>{const el=root.querySelector('[role=alert]');if(el)el.textContent=e.message;};
 async function list(){
  view='list';receipt=null;root.innerHTML=head('iPhone Plan Applications')+'<p>Loading applications…</p>';
  try{data=demo?(data.length?data:demoData()):await request('list');}catch(e){err(e);return;}
  root.innerHTML=head('iPhone Plan Applications')+'<div class="plan-actions">'+btn('settings','Plan settings')+'</div><div class="plan-metrics"></div><label>Search applications<input data-search type="search" placeholder="Name, phone or reference"></label><label>Status<select data-status><option value="">All statuses</option>'+states.map(s=>'<option>'+s+'</option>').join('')+'</select></label><div data-results></div>';
  root.querySelector('[data-search]').value=search;root.querySelector('[data-status]').value=filter;
  const metrics=[['New',data.filter(a=>a.status==='New').length],['Approved',data.filter(a=>a.status==='Approved').length],['Payments due',data.filter(a=>next(a)?.due===today()).length],['Overdue',data.filter(a=>status(a)==='Overdue').length],['Completed',data.filter(a=>a.status==='Completed').length]];
  root.querySelector('.plan-metrics').innerHTML=metrics.map(([k,v])=>'<div><strong>'+v+'</strong>'+k+'</div>').join('');
  function results(){const rows=data.filter(a=>(!filter||status(a)===filter)&&[a.full_name,a.phone,a.reference].join(' ').toLowerCase().includes(search.toLowerCase()));
   const cols=['Customer','WhatsApp','iPhone','Deposit','Repayment','Status','Next due',''];
   root.querySelector('[data-results]').innerHTML=rows.length?'<table class="plan-table"><thead><tr>'+cols.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(a=>'<tr>'+[esc(a.full_name),esc(a.phone),esc(a.device.model),ngn(a.quote.deposit),ngn(a.quote.regular),esc(status(a)),esc(next(a)?.due||'—'),'<button class="plan-secondary" data-id="'+esc(a.id)+'">View</button>'].map((v,i)=>'<td data-label="'+cols[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>No applications match.</p>';}
  root.querySelector('[data-search]').oninput=e=>{search=e.target.value;results();};root.querySelector('[data-status]').onchange=e=>{filter=e.target.value;results();};results();
 }
 async function detail(id){
  current=demo?data.find(a=>a.id===id):await request('detail',null,id);view='detail';
  const a=current,due=next(a),outstanding=a.quote.repayable-a.schedule.reduce((sum,r)=>sum+r.received,0);
  root.innerHTML=head('Application detail')+btn('list','All applications')+'<p><strong>'+esc(a.reference)+'</strong> · '+esc(status(a))+'</p><h2>'+esc(a.full_name)+'</h2>'+dl([['WhatsApp',a.phone],['Email',a.email||'—'],['NIN',a.last4?'•••••••'+a.last4:'Verify in store'],['Preferred visit',a.visit]])+'<div class="plan-actions">'+(a.last4?btn('reveal','Reveal NIN'):'')+(a.hasStatement?btn('statement','View bank statement'):'')+'</div><div data-sensitive></div>'+device(a.device)+breakdown(a.quote)+dl([['Instalment balance',ngn(outstanding)],['Next due',due?.due||'—'],['Deposit received',a.deposit_received?'Yes':'No']])+'<h2>Application actions</h2><div class="plan-actions">'+(a.status==='New'?btn('verify','Mark as verified'):'')+(['New','Verified'].includes(a.status)?btn('decline','Decline'):'')+(a.status==='Approved'?(a.deposit_received?btn('collect','Confirm device collected'):btn('deposit','Confirm deposit received')):'')+'</div>'+
  (a.status==='Verified'?'<label>Agreed schedule start date<input data-start type="date" value="'+esc(a.visit)+'"></label><div data-dates></div><label><input type="checkbox" data-accepted> Customer accepted these dates and amounts.</label>'+btn('approve','Approve plan'):'')+
  '<h2>Repayment schedule</h2>'+(a.schedule.length?a.schedule.map(r=>'<div class="plan-row"><strong>Payment '+r.seq+' · '+esc(r.due)+'</strong>'+dl([['Expected',ngn(r.expected)],['Received',ngn(r.received)],['Outstanding',ngn(r.expected-r.received)],['Status',r.received===r.expected?'Paid':r.received?'Part-paid':r.due<today()?'Overdue':'Scheduled']])+(['Collected','Paying'].includes(a.status)&&r.received<r.expected?'<button class="plan-secondary" data-pay="'+r.seq+'">Record payment</button>':'')+'</div>').join(''):'<p>Proposed dates</p>'+dateList(a.proposed))+'<div data-payment></div>';
  if(due){const text='Hello '+a.full_name.split(' ')[0]+', this is a friendly reminder from Mikee Gadget Plug that your iPhone instalment of '+ngn(due.expected-due.received)+' is due on '+due.due+'. Your reference is '+a.reference+'. Thank you.';
   root.insertAdjacentHTML('beforeend',demo?'<p>Send WhatsApp reminder · preview</p>':'<a class="plan-secondary" target="_blank" rel="noopener" href="https://wa.me/'+esc(a.phone.replace(/\D/g,''))+'?text='+encodeURIComponent(text)+'">Send WhatsApp reminder</a>');}
  const start=root.querySelector('[data-start]');if(start){const refresh=()=>{root.querySelector('[data-dates]').innerHTML=validDate(start.value)?dateList(schedule(a.quote,start.value)):'';root.querySelector('[data-accepted]').checked=false;};start.oninput=refresh;refresh();}
 }
 async function edit(){
  view='settings';if(!demo)settings=await request('settings');const s=settings;
  root.innerHTML=head('iPhone plan settings')+btn('list','All applications')+'<p>Changes apply to future quotes and applications.</p><form><label><input type="checkbox" name="enabled" '+(s.enabled?'checked':'')+'> Enable in-store plan</label><label>Initial deposit (%)<input type="number" name="deposit" min="0.01" max="99.99" step="0.01" value="'+s.deposit_bps/100+'" required></label><label>Monthly flat interest (%)<input type="number" name="rate" min="0" max="100" step="0.01" value="'+s.rate_bps/100+'" required></label><fieldset><legend>Months available</legend>'+[1,2,3].map(v=>'<label><input type="checkbox" name="months" value="'+v+'" '+(s.durations.includes(v)?'checked':'')+'> '+v+'</label>').join('')+'</fieldset><fieldset><legend>Payment frequencies</legend>'+['weekly','monthly'].map(v=>'<label><input type="checkbox" name="frequency" value="'+v+'" '+(s.frequencies.includes(v)?'checked':'')+'> '+v+'</label>').join('')+'</fieldset><label>Eligible variant SKUs<textarea name="skus" rows="3" placeholder="One exact catalogue SKU per line">'+esc(s.allowlist.join('\n'))+'</textarea></label><small>Leave blank for all eligible iPhones, including Wi-Fi-only models.</small><h2>Sample quote</h2><label>Device price (₦)<input name="price" type="number" min="1" value="1098000"></label><p data-example></p><button class="plan-primary">Save settings</button><small data-saved role="status"></small></form>';
  const f=root.querySelector('form');function draft(){const fd=new FormData(f);return {...s,enabled:f.enabled.checked,deposit_bps:Math.round(Number(f.deposit.value)*100),rate_bps:Math.round(Number(f.rate.value)*100),allowlist:f.skus.value.split('\n').map(v=>v.trim()).filter(Boolean),durations:fd.getAll('months').map(Number),frequencies:fd.getAll('frequency')};}
  function example(){try{const v=draft(),t=terms(v),q=calculate(Number(f.price.value),v,t.months,t.frequency);f.querySelector('[data-example]').textContent=ngn(q.deposit)+' today, then '+q.count+' '+t.frequency+' payments. Regular '+ngn(q.regular)+' · final '+ngn(q.last)+'.';}catch{f.querySelector('[data-example]').textContent='Choose valid settings to preview a quote.';}}
  f.oninput=example;example();f.onsubmit=async e=>{e.preventDefault();try{const v=draft();if(!settingsValid(v))throw Error('Choose valid percentages, months and frequencies.');settings=demo?{...v,revision:v.revision+1}:await request('settings',v);await edit();root.querySelector('[data-saved]').textContent=demo?' Sample settings saved for this preview session.':' Settings saved.';}catch(e){err(e);}};
 }
 async function change(action,extras={}){
  const a=current;
  if(!confirm(({reveal:'Reveal the full NIN and record access?',approve:'Approve the accepted schedule?',decline:'Decline this application?',payment:'Confirm this payment was received?',statement:'Open the private statement and record access?'})[action]||'Confirm this action?'))return;
  const p={id:a.id,request:receipt||crypto.randomUUID(),...extras};let result={};
  if(!demo){result=await request(action,p);}else{
   const map={verify:'Verified',approve:'Approved',decline:'Declined',collect:'Collected'};
   if(map[action])a.status=map[action];if(action==='deposit')a.deposit_received=true;if(action==='approve')a.schedule=schedule(a.quote,p.start).map(r=>({...r,received:0}));
   if(action==='payment'){const r=a.schedule.find(x=>x.seq===p.seq);const rem=r.expected-r.received;r.received+=p.portion==='half'?Math.ceil(rem/2):rem;a.status=next(a)?'Paying':'Completed';}result.nin='00000000000';
  }
  if(action==='reveal'){const box=root.querySelector('[data-sensitive]');box.textContent='NIN: '+result.nin;setTimeout(()=>{box.textContent='';},15000);return;}
  if(action==='statement'){const box=root.querySelector('[data-sensitive]'),a=document.createElement('a');a.href=result.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open statement (60 seconds)';box.replaceChildren(a);return;}
  receipt=null;await detail(a.id);
 }
 root.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const op=b.dataset.action;
 try{if(b.dataset.id)return await detail(b.dataset.id);if(b.dataset.pay){const seq=Number(b.dataset.pay),r=current.schedule.find(x=>x.seq===seq);receipt=crypto.randomUUID();const box=root.querySelector('[data-payment]');box.innerHTML='<h3>Record payment '+seq+'</h3><label>Amount received<select data-portion><option value="all">Outstanding balance · '+ngn(r.expected-r.received)+'</option><option value="half">Half of balance · '+ngn(Math.ceil((r.expected-r.received)/2))+'</option></select></label><button data-record="'+seq+'" class="plan-primary">Confirm receipt</button>';box.scrollIntoView({block:'center'});return;}
 if(b.dataset.record){b.disabled=true;try{await change('payment',{seq:Number(b.dataset.record),portion:root.querySelector('[data-portion]').value});}finally{b.disabled=false;}return;}
 if(op==='list')return await list();if(op==='settings')return await edit();if(!op)return;
 const extras={};if(op==='approve'){extras.start=root.querySelector('[data-start]').value;extras.accepted=root.querySelector('[data-accepted]').checked;if(!extras.accepted||!validDate(extras.start))throw Error('Confirm the customer accepted this schedule.');}
 b.disabled=true;try{await change(op,extras);}finally{b.disabled=false;}
 }catch(e){err(e);}};
 await list();
}
