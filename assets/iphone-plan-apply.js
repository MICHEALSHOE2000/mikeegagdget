import {endpoint,read,config,quote,device,esc,ngn,breakdown,dateList,schedule,today,terms} from './iphone-plan.js';
import {termsVersion,phoneNumber} from '../commerce/iphone-plan.mjs';
import {PAYMENT_WHATSAPP} from '../commerce/bank-details.mjs';
const el=document.querySelector('#application'),params=new URLSearchParams(location.search);
const request={id:crypto.randomUUID(),secret:crypto.randomUUID()},customer={};
const error=t=>{el.querySelector('[role=alert]').textContent=t;};
const action=(label,type='submit')=>'<button class="plan-primary" type="'+type+'">'+label+'</button>';
const back='<button class="plan-secondary" type="button" data-back>Back</button>';
async function start(){
 const s=await config();if(!s.enabled)throw Error('The in-store plan is currently unavailable.');
 const initial=terms(s);let months=Number(params.get('months'))||initial.months,frequency=params.get('frequency')||initial.frequency;
 let current;const sku=params.get('sku'),color=params.get('color')||'';
 async function fetchQuote(){current=await quote(sku,months,frequency);current.device.color=color;}
 await fetchQuote();
 function plan(){
 el.innerHTML='<small class="plan-note">Step 1 of 3</small><h1>Your selected plan</h1>'+device(current.device)+'<form><label>Repayment duration<select name="months">'+s.durations.map(n=>'<option value="'+n+'" '+(months===n?'selected':'')+'>'+n+' month'+(n>1?'s':'')+'</option>').join('')+'</select></label><label>Payment frequency<select name="frequency">'+s.frequencies.map(v=>'<option '+(frequency===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label><div class="plan-summary"></div><div class="plan-actions">'+action('Continue')+'</div><p role="alert" class="plan-error"></p></form>';
 const f=el.querySelector('form');f.querySelector('.plan-summary').innerHTML='Deposit due in store after approval <strong>'+ngn(current.quote.deposit)+'</strong><br>'+ngn(current.quote.regular)+' per '+(frequency==='weekly'?'week':'month')+' · '+current.quote.count+' payments';
 f.onchange=async()=>{months=Number(f.months.value);frequency=f.frequency.value;for(const c of f.elements)c.disabled=true;try{await fetchQuote();plan();}catch{error('Quote unavailable. Please refresh to try again.');}};
 f.onsubmit=e=>{e.preventDefault();info();};
 }
 function info(){
 el.innerHTML='<small class="plan-note">Step 2 of 3</small><h1>Your information</h1><p>Start online with your 11-digit NIN. A bank statement covering the last three months is required. You must visit our Computer Village store in Ikeja for final verification.</p>'+(s.preview?'<p class="plan-note">Preview uses fictional contact and identity details.</p>':'')+'<form><label>Full name<input name="name" autocomplete="name" maxlength="100" required></label><label>WhatsApp number<input name="phone" type="tel" autocomplete="tel" required></label><label>Email address (optional)<input name="email" type="email" maxlength="254"></label><label>NIN<input name="nin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{11}" minlength="11" maxlength="11" required></label><small>Enter your 11-digit National Identification Number.</small><label>Preferred store visit<input name="visit" type="date" min="'+today()+'" required></label><label>Three-month bank statement<select name="documentMode"><option value="bring">I’ll bring it to the store</option><option value="upload">Upload PDF securely</option></select></label><div data-file hidden><label>Statement PDF (up to 3 MiB)<input type="file" accept="application/pdf" name="statement"></label></div><div class="plan-actions">'+back+action('Review application')+'</div><p role="alert" class="plan-error"></p></form>';
 const f=el.querySelector('form');const sample={name:'Ada Sample',phone:'08000000000',email:'',nin:'00000000000',visit:today(),documentMode:'bring'};
 for(const k of ['name','phone','email','nin','visit','documentMode']){const field=f.elements.namedItem(k);field.value=customer[k]??(s.preview?sample[k]:k==='documentMode'?'bring':'');if(s.preview&&['name','phone','email','nin'].includes(k))field.readOnly=true;}
 if(!s.preview&&!s.uploads)f.documentMode.querySelector('[value=upload]').disabled=true;
 function fileChoice(){const show=f.documentMode.value==='upload';f.querySelector('[data-file]').hidden=!show;f.statement.required=show&&!s.preview;f.statement.disabled=s.preview||!show;if(s.preview&&show)f.querySelector('[data-file] label').firstChild.textContent='Sample PDF used in preview ';}
 fileChoice();f.documentMode.onchange=fileChoice;f.querySelector('[data-back]').onclick=plan;
 f.onsubmit=async e=>{e.preventDefault();try{Object.assign(customer,Object.fromEntries(new FormData(f)));customer.phone=phoneNumber(customer.phone);customer.pdf=undefined;
 if(customer.documentMode==='upload'&&!s.preview){const file=f.statement.files[0];if(!file||file.size>3145728)throw Error('Choose a PDF under 3 MiB.');customer.pdf=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('Unable to read this PDF.'));r.readAsDataURL(file);});}
 delete customer.statement;review();}catch(err){error(err.message);}};
 }
 function review(){
 const q=current.quote;el.innerHTML='<small class="plan-note">Step 3 of 3</small><h1>Review your application</h1>'+device(current.device)+'<p>'+esc(customer.name)+' · '+esc(customer.phone)+'<br>NIN ending '+esc(customer.nin.slice(-4))+(customer.email?'<br>'+esc(customer.email):'')+'<br>Visit '+esc(customer.visit)+' · '+(customer.documentMode==='bring'?'Bring statement to store':'PDF statement')+'</p>'+breakdown(q)+'<details open><summary>Proposed '+q.frequency+' schedule</summary>'+dateList(schedule(q,customer.visit))+'</details><p>Store pickup only. Dates are proposed from your visit and confirmed before you accept the agreement. No payment is collected here.</p><form><label><input type="checkbox" required> I agree to Mikee Gadget using my NIN and bank statement only to assess this plan.</label><p><a href="/privacy-policy/#iphone-plan" target="_blank" rel="noopener">Privacy notice</a> · <a href="/terms/" target="_blank" rel="noopener">Store terms</a></p><div class="plan-actions">'+back+action(s.preview?'Submit sample application':'Submit application')+'</div><p role="alert" class="plan-error"></p></form>';
 const f=el.querySelector('form');f.querySelector('[data-back]').onclick=info;
 f.onsubmit=async e=>{e.preventDefault();const submit=f.querySelector('[type=submit]');submit.disabled=true;try{
 const a=s.preview?{reference:'MGP-DE0123',device:current.device,quote:q,visit:customer.visit,status:'New'}:await read(endpoint+'&action=submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...customer,...request,sku,months,frequency,color,version:termsVersion,revision:current.revision,review:q,consent:true,fulfillment:'pickup'})});
 const statementAtStore=customer.documentMode==='bring';for(const k of Object.keys(customer))delete customer[k];done({...a,statementAtStore});
 }catch(err){error(err.message);submit.disabled=false;const b=document.createElement('button');b.type='button';b.className='plan-secondary';b.textContent='Refresh quote';b.onclick=async()=>{try{await fetchQuote();plan();}catch(e){error(e.message);}};f.querySelector('[role=alert]').append(' ',b);}};
 }
 function done(a){
 const text='Hello Mikee Gadget, I have applied for the In-store iPhone Plan. My application reference is '+a.reference+'. I would like to confirm my store visit.';
 el.innerHTML='<h1>Application received</h1><strong class="plan-chip">'+esc(a.reference)+'</strong>'+device(a.device)+'<p>Your online application is with our team. Visit our Computer Village store in Ikeja with your NIN for final verification.'+(a.statementAtStore?' Bring your bank statement covering the last three months.':'')+' After approval, pay your deposit and collect your iPhone.</p><dl class="plan-dl">'+[['Status',a.status],['Initial deposit',ngn(a.quote.deposit)],['Regular '+a.quote.frequency+' payment',ngn(a.quote.regular)],['Duration',a.quote.months+' month(s)'],['Preferred visit',a.visit]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+(s.preview?'<span class="plan-secondary">Chat on WhatsApp · preview</span>':'<a class="plan-primary" href="https://wa.me/'+PAYMENT_WHATSAPP+'?text='+encodeURIComponent(text)+'">Chat on WhatsApp</a>');
 }
 plan();
}
start().catch(e=>{el.innerHTML='<h1>In-store iPhone Plan</h1><p>'+esc(e.message)+'</p><a href="/financing/">Return to financing</a>';});
