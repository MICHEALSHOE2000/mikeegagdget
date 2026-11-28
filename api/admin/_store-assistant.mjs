// Admin → Store Assistant (runs inside manage.mjs; the Hobby plan allows 12 functions).
//  plan:    {action:'assistant-plan', text}            → proposed changes, nothing saved
//  apply:   {action:'assistant-apply', ops, source}     → checked again here and in the database, saved as one history entry
//  undo:    {action:'assistant-undo', batch}            → reverses one history entry
//  history: GET ?kind=history                            → the latest entries
// The AI only rewrites lines the rules couldn't read, into plain text that the same rules read again; a rewrite that
// mentions a price or product word the owner didn't write is thrown away. It never touches the database.
import {db} from '../_shop.mjs';
import {plan,validateOps,aiRequest,aiRewrites,grounded,MAX_TEXT} from '../../commerce/store-assistant.mjs';
import {MIKEE_CONFIG} from '../../commerce/store-config.mjs';
const INVENTORY='checkout_inventory?select=sku,price_ngn,enabled,product_data,updated_at&order=sku&limit=5000';
export const aiOn=(env=process.env)=>env.MIKEE_AI_MODE==='openai'&&!!env.OPENAI_API_KEY;

export async function planWithAi(text,inventory,{client,env=process.env,config=MIKEE_CONFIG}={}){
 const items=plan(text,inventory,{config});
 const unclear=items.map((it,i)=>({it,i})).filter(x=>x.it.unclear).slice(0,20);
 if(!unclear.length||!aiOn(env))return {items,ai:false};
 try{
  const api=client||new (await import('openai')).default({apiKey:env.OPENAI_API_KEY,timeout:15000,maxRetries:0});
  const res=await api.chat.completions.create({model:env.OPENAI_MODEL||'gpt-6-luna',messages:aiRequest(unclear.map(x=>x.it.text),inventory),response_format:{type:'json_object'},max_completion_tokens:900,reasoning_effort:env.OPENAI_REASONING_EFFORT||'none'});
  let used=false;
  for(const {i,text:rewritten} of aiRewrites(res?.choices?.[0]?.message?.content||'',unclear.length)){
   const target=unclear[i];if(!grounded(target.it.text,rewritten,inventory))continue;
   const [again]=plan(rewritten,inventory,{config});
   if(again&&!again.unclear){items[target.i]={...again,text:target.it.text,ai:true,notes:[...(again.notes||[]),`Understood as “${rewritten}”`]};used=true;}
  }
  return {items,ai:used};
 }catch{return {items,ai:false};}
}

export async function assistantPost(body,user,{dbi=db,config=MIKEE_CONFIG,planner=planWithAi}={}){
 const action=body?.action;
 if(action==='assistant-plan'){
  const text=typeof body.text==='string'?body.text.trim():'';
  if(!text)return [400,{error:'Type what you want to do.'}];if(text.length>MAX_TEXT)return [400,{error:'That message is too long. Send it in smaller parts.'}];
  return [200,await planner(text,await dbi(INVENTORY),{config})];
 }
 if(action==='assistant-apply'){
  const ops=body.ops;if(!Array.isArray(ops)||!ops.length)return [400,{error:'Tick at least one change.'}];
  const skus=[...new Set(ops.map(o=>String(o?.sku||'')))].slice(0,300);
  const current=(await dbi(INVENTORY)).filter(r=>skus.includes(r.sku));
  let checked;try{checked=validateOps(ops,current,config);}catch(e){return [400,{error:e.message}];}
  const summary=typeof body.summary==='string'?body.summary.slice(0,300):'',source=typeof body.source==='string'?body.source.slice(0,4000):'';
  try{return [200,await dbi('rpc/shop_admin_apply_changes',{method:'POST',body:{p_actor:user.id,p_summary:summary,p_source:source,p_ops:checked}})];}
  catch{return [409,{error:'Nothing was saved: a product changed while you were checking. Tap “Check” again.'}];}
 }
 if(action==='assistant-undo'){
  if(typeof body.batch!=='string'||!/^[0-9a-f-]{36}$/.test(body.batch))return [400,{error:'Unknown history entry.'}];
  try{return [200,await dbi('rpc/shop_admin_undo_batch',{method:'POST',body:{p_actor:user.id,p_batch:body.batch}})];}
  catch{return [409,{error:'This change could not be undone (it may already be undone).'}];}
 }
 return null;
}
export const history=(dbi=db)=>dbi('shop_change_batches?select=id,summary,source_text,created_at,undone_at,undo_report,ops&order=created_at.desc&limit=30');
