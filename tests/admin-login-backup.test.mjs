import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-role';
const {backupSignInLink}=await import('../api/admin/login.mjs');

test('backup sign-in asks Supabase for a magic link and emails it to the owner only',async()=>{
 const calls=[];let sent;
 const fetcher=async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>({action_link:'https://example.supabase.co/auth/v1/verify?token=abc&type=magiclink&redirect_to=https://www.mikeegadget.com.ng/admin/'})};};
 const out=await backupSignInLink({redirect:'https://www.mikeegadget.com.ng/admin/',fetcher,send:async m=>{sent=m;return {status:'accepted'};}});
 assert.equal(out.status,'accepted');
 assert.match(calls[0].url,/\/auth\/v1\/admin\/generate_link\?redirect_to=https%3A%2F%2Fwww\.mikeegadget\.com\.ng%2Fadmin%2F$/);
 const body=JSON.parse(calls[0].opts.body);assert.equal(body.type,'magiclink');assert.equal(body.email,'aderintomicheal6@gmail.com');
 assert.equal(sent.to,'aderintomicheal6@gmail.com');
 assert.ok(sent.text.includes('token=abc'));assert.ok(sent.html.includes('token=abc&amp;type=magiclink'));
});
test('backup sign-in fails safely when Supabase gives no link',async()=>{
 let sent=false;
 const out=await backupSignInLink({redirect:'https://www.mikeegadget.com.ng/admin/',fetcher:async()=>({ok:true,json:async()=>({})}),send:async()=>{sent=true;return {status:'accepted'};}});
 assert.equal(out.status,'failed');assert.equal(sent,false);
 const out2=await backupSignInLink({redirect:'x',fetcher:async()=>({ok:false,json:async()=>({})}),send:async()=>{sent=true;}});
 assert.equal(out2.status,'failed');assert.equal(sent,false);
});
test('login falls back to the backup sender when Supabase email fails',async()=>{
 const src=(await import('node:fs')).readFileSync('api/admin/login.mjs','utf8');
 assert.match(src,/if\(!r\.ok\)\{[\s\S]*backupSignInLink/);
 assert.doesNotMatch(src,/console\.(log|error)\([^)]*link\)/);
});
