import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {db,env,reply,sameOrigin} from './_shop.mjs';
import {requireAdmin} from './admin/_auth.mjs';
import {pricedVariant} from '../commerce/deals.mjs';
import {defaults,eligible,calculate,schedule,settingsValid,termsVersion,phoneNumber,today,validDate,deviceSummary,assertSameQuote} from '../commerce/iphone-plan.mjs';

const table='shop_iphone_plan_',bucket='iphone-plan-statements';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const hash=s=>createHash('sha256').update(s).digest('hex');
const rpc=(name,body)=>db('rpc/'+table+name,{method:'POST',body});
const latest=async()=>(await db(table+'settings?select=*&order=revision.desc&limit=1'))[0];
export const preview=()=>process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='feature/in-store-iphone-plan';
const live=()=>process.env.IPHONE_PLAN_ENABLED==='true'&&!preview();
const publicSettings=s=>Object.fromEntries(Object.keys(defaults).map(k=>[k,s[k]]));
export async function planSettings(){
 if(preview())return {...defaults,enabled:true,preview:true};
 if(!live())return {...defaults,enabled:false};
 return {...publicSettings(await latest()),uploads:process.env.IPHONE_PLAN_STATEMENTS_READY==='true'};
}
async function rows(){
 return db('rpc/shop_deal_catalogue',{method:'POST',body:{}});
}
export async function quoteFor(sku,s,months,frequency){
 let source;
 try{source=(await rows()).find(r=>r.sku===sku);}catch(e){if(!preview())throw e;}
 if(!source&&preview()){
  const {readFile}=await import('node:fs/promises');
  const snapshot=JSON.parse(await readFile(new URL('../assets/shop-data.json',import.meta.url),'utf8')).find(v=>v.sku===sku);
  if(snapshot)source={sku,price_ngn:snapshot.price,enabled:snapshot.enabled,product_data:snapshot,deal_position:null};
 }
 if(!source)throw Error('Unavailable');
 const v=pricedVariant(source,!!source.deal_position);
 if(!eligible(v,s))throw Error('Unavailable');
 return {source,device:deviceSummary(v),quote:calculate(v.price,s,months,frequency)};
}
function bad(message,status=400){throw Object.assign(Error(message),{safe:true,status});}
function key(){const k=Buffer.from(env('IPHONE_PLAN_NIN_KEY_V1'),'base64');if(k.length!==32)throw Error('Invalid configuration');return k;}
function crypt(id,nin){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(id));
 const data=Buffer.concat([c.update(nin,'utf8'),c.final()]);
 return ['v1',iv.toString('base64'),c.getAuthTag().toString('base64'),data.toString('base64')].join('.');
}
function decrypt(id,encrypted){
 const [version,iv,tag,data]=encrypted.split('.');if(version!=='v1')throw Error('Unknown version');
 const c=createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'base64'));c.setAAD(Buffer.from(id));c.setAuthTag(Buffer.from(tag,'base64'));return Buffer.concat([c.update(Buffer.from(data,'base64')),c.final()]).toString();
}
async function limit(req,type,max,seconds){
 const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown';
 const ok=await rpc('limit',{p_token:hash(type+':'+ip),p_max:max,p_seconds:seconds});if(!ok)bad('Please wait before trying again.',429);
}
async function storage(path,options){
 const service=env('SUPABASE_SERVICE_ROLE_KEY');
 return fetch(env('SUPABASE_URL')+'/storage/v1/'+path,{...options,headers:{apikey:service,Authorization:'Bearer '+service,...options.headers},signal:AbortSignal.timeout(15000)});
}
export async function validatePdf(base64){
 if(typeof base64!=='string'||base64.length>4194304||!base64.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))bad('Choose a PDF under 3 MiB.');
 const bytes=Buffer.from(base64,'base64');
 if(bytes.length>3145728||!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||!bytes.subarray(-1024).toString('latin1').trimEnd().endsWith('%%EOF'))bad('Choose a complete PDF file.');
 const {PDFDocument,PDFDict,PDFName,PDFArray,PDFStream}=await import('pdf-lib');
 try{
  const pdf=await PDFDocument.load(bytes,{throwOnInvalidObject:true,updateMetadata:false});
  if(!pdf.getPageCount()||pdf.getPageCount()>200)throw Error();
  const forbidden=new Set(['JavaScript','JS','Launch','EmbeddedFiles','EmbeddedFile','RichMedia','XFA','AA','OpenAction','SubmitForm','GoToR','URI','Filespec','AcroForm']);
  function inspect(obj,depth=0){if(depth>80)throw Error();if(obj instanceof PDFStream)obj=obj.dict;
   if(obj instanceof PDFDict)for(const [k,v] of obj.entries()){inspect(k,depth+1);inspect(v,depth+1);}
   else if(obj instanceof PDFArray)for(const v of obj.asArray())inspect(v,depth+1);
   else if(obj instanceof PDFName&&forbidden.has(obj.decodeText()))throw Error();
  }
  for(const [,obj] of pdf.context.enumerateIndirectObjects())inspect(obj);
 }catch{bad('Use a standard, unlocked statement PDF or bring it to the store.');}
 return bytes;
}
function confirmation(a){
 return {reference:a.reference,device:a.device,quote:a.quote,visit:a.visit,status:a.status};
}
async function submit(req,s){
 const b=req.body||{};
 if(!sameOrigin(req)||req.method!=='POST')bad('Use the store application.',403);
 if(preview())bad('Preview uses sample applications only.',403);
 await limit(req,'apply',8,3600);
 if(!uuid(b.id)||!uuid(b.secret)||b.website||b.consent!==true||b.version!==termsVersion||b.fulfillment!=='pickup'||!['bring','upload'].includes(b.documentMode))bad('Review the application and consent to continue.');
 const fingerprint=createHmac('sha256',key()).update(JSON.stringify([b.secret,b.sku,b.months,b.frequency,b.visit,b.name,b.phone,b.email,b.nin,b.documentMode,b.color,b.review,b.pdf?hash(b.pdf):null])).digest('hex');
 const existing=(await db(table+'applications?id=eq.'+b.id+'&select=reference,device,quote,visit,status,retry_hash'))[0];
 if(existing){if(existing.retry_hash!==fingerprint)bad('This request has already been used.',409);return confirmation(existing);}
 if(!validDate(b.visit)||b.visit<today()||!/^\d{11}$/.test(b.nin)||typeof b.name!=='string'||b.name.trim().length<2||b.name.length>100|| (b.email&&(!/^\S+@\S+\.\S+$/.test(b.email)||b.email.length>254)))bad('Check your contact details, visit date and 11-digit NIN.');
 let phone;try{phone=phoneNumber(b.phone);}catch{bad('Check your WhatsApp number.');}
 let q;try{q=await quoteFor(b.sku,s,b.months,b.frequency);assertSameQuote(b.review,q.quote);if(b.revision!==s.revision)throw Error();}catch{bad('This quote has changed. Return to your plan and review the current terms.',409);}
 const colors=q.source.product_data?.colors;
 const color=String(b.color||'').trim();if(color.length>80||(color&&Array.isArray(colors)&&colors.length&&!colors.includes(color)))bad('Select an available colour.');
 const id=b.id, cipher=crypt(id,b.nin);
 let object=null;
 if(b.documentMode==='upload'){
  if(process.env.IPHONE_PLAN_STATEMENTS_READY!=='true')bad('PDF upload is pending. Please bring your statement to the store.',503);
  const bytes=await validatePdf(b.pdf);object=randomUUID();
  const uploaded=await storage('object/'+bucket+'/'+object,{method:'POST',body:bytes,headers:{'Content-Type':'application/pdf'}});
  if(!uploaded.ok)bad('Statement upload failed. Try again or bring it to the store.',503);
 }
 // A network failure after the transaction may mean it committed. Never delete an object on an ambiguous result.
 const device={...q.device,color},p={id,retry_hash:fingerprint,revision:s.revision,source:q.source,device,quote:q.quote,proposed:schedule(q.quote,b.visit),visit:b.visit,consent_version:termsVersion,identity:{name:b.name.trim(),phone,email:b.email||null,cipher,last4:b.nin.slice(-4),statement_key:object}};
 try{const reference=await rpc('submit',{p});return confirmation({reference,device,quote:q.quote,visit:b.visit,status:'New'});}
 catch{bad('Your submission could not be confirmed. Retry with the same details or review your quote.',409);}
}
export async function planPublic(req,res){
 try{
  const s=await planSettings();
  const op=req.query?.action||'settings';
  if(!s.enabled)return op==='settings'?reply(res,200,{enabled:false}):reply(res,404,{error:'The plan is unavailable.'});
  if(op==='settings'&&req.method==='GET')return reply(res,200,s);
  if(op==='quote'&&req.method==='GET'){
   if(!preview())await limit(req,'quote',100,60);
   try{const {device,quote}=await quoteFor(req.query.sku,s,Number(req.query.months),req.query.frequency);return reply(res,200,{device,quote,revision:s.revision});}catch{return reply(res,404,{error:'This variant is unavailable for the plan.'});}
  }
  if(op==='submit')return reply(res,201,await submit(req,s));
  return reply(res,405,{error:'Unsupported request.'});
 }catch(e){return reply(res,e.safe?e.status:503,{error:e.safe?e.message:'The plan is temporarily unavailable.'});}
}
const idFields='full_name,phone,email,last4,statement_key';
async function loadAccount(id){
 const [applications,ident,scheduleRows,payments]=await Promise.all([
  db(table+'applications?id=eq.'+id+'&select=id,reference,device,quote,visit,proposed,status,deposit_received,agreed_on,terminal_at,legal_hold'),
  db(table+'identity?id=eq.'+id+'&select='+idFields),
  db(table+'schedule?id=eq.'+id+'&order=seq'),db(table+'payments?id=eq.'+id+'&order=created_at')]);
 if(!applications[0])bad('Application unavailable.',404);
 const identity=ident[0];const items=scheduleRows.map(r=>({...r,received:payments.filter(p=>p.seq===r.seq).reduce((a,p)=>a+p.received,0)}));
 const {statement_key,...contact}=identity;
 return {...applications[0],...contact,hasStatement:!!statement_key,schedule:items,payments};
}
export async function planAdmin(req,res){
 try{
  if(preview())bad('The preview uses sample records.',403);
  let user;try{user=await requireAdmin(req);}catch{bad('Administrator sign-in required.',401);}
  const b=req.body||{},action=req.query.action;
  if(req.method==='GET'&&action==='settings')return reply(res,200,publicSettings(await latest()));
  if(req.method==='GET'&&action==='list'){
   const list=[];for(let skip=0;;skip+=250){
    const batch=await db(table+'applications?select=id,reference,device,quote,visit,status,deposit_received,shop_iphone_plan_identity(full_name,phone),shop_iphone_plan_schedule(seq,due,expected),shop_iphone_plan_payments(seq,received)&order=consent_at.desc,id&limit=250&offset='+skip);
    for(const a of batch){const c=a.shop_iphone_plan_identity,items=a.shop_iphone_plan_schedule.map(r=>({...r,received:a.shop_iphone_plan_payments.filter(p=>p.seq===r.seq).reduce((sum,p)=>sum+p.received,0)}));list.push({id:a.id,reference:a.reference,device:a.device,quote:a.quote,status:a.status,...(Array.isArray(c)?c[0]:c),schedule:items});}
    if(batch.length<250)break;
   }return reply(res,200,list);
  }
  if(req.method==='GET'&&action==='detail'&&uuid(req.query.id))return reply(res,200,await loadAccount(req.query.id));
  if(req.method!=='POST'||!sameOrigin(req))bad('Use the store manager.',403);
  if(action==='settings'){
   if(!settingsValid(b)||!Number.isSafeInteger(b.revision))bad('Review the settings.');
   const prev=await latest();if(prev.revision!==b.revision)bad('Settings changed. Reload and try again.',409);
   const next={...publicSettings(b),revision:b.revision+1,actor:user.id};
   await db(table+'settings',{method:'POST',body:next});return reply(res,200,publicSettings(next));
  }
  if(!uuid(b.id)||!uuid(b.request))bad('Invalid application or request.');
  const p={id:b.id,actor:user.id,action,request:b.request};
  if(action==='approve'){
   if(!validDate(b.start)||b.accepted!==true)bad('Confirm the agreed dates before approval.');
   p.schedule=schedule((await loadAccount(b.id)).quote,b.start);p.start=b.start;p.agreement='accepted';
  }
  if(action==='payment'){
   if(!Number.isInteger(b.seq)||!['all','half'].includes(b.portion))bad('Choose an instalment and payment portion.');
   const a=await loadAccount(b.id),r=a.schedule.find(row=>row.seq===b.seq);
   if(!r)bad('Instalment unavailable.');
   const prior=a.payments.find(payment=>payment.receipt===b.request);
   const remaining=r.expected-r.received;
   const amount=prior?prior.received:b.portion==='half'?Math.ceil(remaining/2):remaining;
   if(amount<=0)bad('This payment has already been received.');
   Object.assign(p,{seq:b.seq,amount});
  }
  await rpc('action',{p});
  if(action==='reveal'){const row=(await db(table+'identity?id=eq.'+b.id+'&select=nin_cipher'))[0];return reply(res,200,{nin:decrypt(b.id,row.nin_cipher)});}
  if(action==='statement'){
   const row=(await db(table+'identity?id=eq.'+b.id+'&select=statement_key'))[0];if(!row.statement_key)bad('No statement uploaded.');
   const r=await storage('object/sign/'+bucket+'/'+row.statement_key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});
   if(!r.ok)throw Error();const {signedURL}=await r.json();return reply(res,200,{url:env('SUPABASE_URL')+'/storage/v1'+signedURL});
  }
  return reply(res,200,{ok:true});
 }catch(e){return reply(res,e.safe?e.status:409,{error:e.safe?e.message:'The action could not be completed. Refresh the application before retrying.'});}
}
