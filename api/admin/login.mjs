import {env,reply,sameOrigin} from '../_shop.mjs';
import {ADMIN_EMAIL} from './_auth.mjs';
import {sendEmail} from '../../commerce/email.mjs';

// Backup route: if Supabase cannot send its sign-in email (for example the email provider rejects the
// sender), the server asks Supabase for the same one-time sign-in link and emails it through the store's
// own Resend sender, which reaches the owner's inbox even before the domain is verified.
export async function backupSignInLink({redirect,fetcher=fetch,send=sendEmail}){
 const r=await fetcher(env('SUPABASE_URL')+'/auth/v1/admin/generate_link?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers:{apikey:env('SUPABASE_SERVICE_ROLE_KEY'),Authorization:'Bearer '+env('SUPABASE_SERVICE_ROLE_KEY'),'Content-Type':'application/json'},body:JSON.stringify({type:'magiclink',email:ADMIN_EMAIL,redirect_to:redirect}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)return {status:'failed'};
 const data=await r.json().catch(()=>({}));
 const link=data.action_link||data.properties?.action_link;
 if(typeof link!=='string'||!link.startsWith('https://'))return {status:'failed'};
 const safe=link.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
 return send({to:ADMIN_EMAIL,subject:'Your Mikee Gadget Plug sign-in link',
  text:'Tap this link to sign in to your store manager. It works once and expires soon.\n\n'+link+'\n\nIf you did not ask to sign in, ignore this email.',
  html:'<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111"><h2 style="margin:0 0 12px">Sign in to Mikee Gadget Plug</h2><p>Tap the button to sign in to your store manager. The link works once and expires soon.</p><p style="margin:24px 0"><a href="'+safe+'" style="background:#0b7953;color:#fff;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:bold;display:inline-block">Sign in to the store manager</a></p><p style="color:#666;font-size:13px">If you did not ask to sign in, ignore this email.</p></div>'});
}

export default async function handler(req,res){
 if(req.method!=='POST')return reply(res,405,{error:'Method not allowed'});
 try{
  if(!sameOrigin(req))return reply(res,403,{error:'Use the administrator sign-in page.'});
  if(String(req.body?.email||'').trim().toLowerCase()!==ADMIN_EMAIL)return reply(res,403,{error:'Use the configured administrator email.'});
  // On a preview deployment the link returns to that preview, so new admin features can be tried before release.
  const redirect=new URL('/admin/',process.env.VERCEL_ENV==='preview'?req.headers.origin:env('SHOP_ORIGIN')).href;
  const r=await fetch(env('SUPABASE_URL')+'/auth/v1/otp?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers:{apikey:(process.env.SUPABASE_PUBLISHABLE_KEY||env('SUPABASE_SERVICE_ROLE_KEY')),'Content-Type':'application/json'},body:JSON.stringify({email:ADMIN_EMAIL,create_user:true}),signal:AbortSignal.timeout(15000)});
  if(r.status===429)return reply(res,429,{error:'Too many sign-in emails were requested. Wait about an hour, request one new link, then open only that newest email.'});
  if(!r.ok){
   console.error('[admin-login] Supabase sign-in email failed with HTTP',r.status,'- using backup sender');
   const backup=await backupSignInLink({redirect}).catch(()=>({status:'failed'}));
   if(backup.status==='accepted')return reply(res,200,{message:'Check your email for your secure sign-in link.'});
   console.error('[admin-login] backup sign-in email failed:',backup.error||backup.status);
   return reply(res,503,{error:'Sign-in email could not be sent. Check email delivery settings or try again later.'});
  }
  return reply(res,200,{message:'Check your email for your secure sign-in link.'});
 }catch{return reply(res,503,{error:'Administrator sign-in is not configured yet.'});}
}
