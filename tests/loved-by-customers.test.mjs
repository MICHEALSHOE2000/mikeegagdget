import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {validateReview,publicReview} from '../commerce/reviews.mjs';
test('reviews carry real photos and a video only with consent; "verified" needs a paid order or a checked receipt',()=>{
 const base={displayName:'Ada',body:'Great phone',evidence:'WhatsApp 20 Nov',place:'Ikeja',device:'iPhone 15 Pro Max',photoUrl:'/images/reviews/a.webp',photoUrls:'/images/reviews/b.webp\n/images/reviews/c.webp',videoUrl:'/media/reviews/a.mp4'};
 assert.throws(()=>validateReview(base),/permission/);
 const row=validateReview({...base,photoConsent:true,verifiedPurchase:true,published:true});
 assert.deepEqual(row.photo_urls,['/images/reviews/b.webp','/images/reviews/c.webp']);assert.equal(row.video_url,'/media/reviews/a.mp4');assert.equal(row.verified_purchase,true);
 const pub=publicReview({...row,display_name:row.display_name});
 assert.equal(pub.photos.length,3);assert.equal(pub.video,'/media/reviews/a.mp4');assert.equal(pub.verified,true);assert.equal(pub.place,'Ikeja');assert.ok(!('evidence' in pub));
 assert.equal(publicReview({...row,verified_purchase:false}).verified,false);
 assert.throws(()=>validateReview({...base,photoConsent:true,videoUrl:'http://x/a.mp4'}),/HTTPS video/);
});
test('the section says "verified buyers" only when every review shown is verified, and stays hidden with none',()=>{
 const js=readFileSync('assets/experience.mjs','utf8');
 assert.match(js,/Loved by customers/);assert.match(js,/mg-live/);assert.match(js,/allVerified\?'verified buyers':'our customers'/);
 assert.match(js,/if\(!items\.length&&!data\.googleUrl\)return;/);
 assert.match(readFileSync('index.html','utf8'),/data-reviews hidden/);
});
test('Chat opens a menu: a person on WhatsApp, Mikee AI, or a call',()=>{
 const l=readFileSync('assets/assistant-launcher.js','utf8');
 for(const s of ['Chat with a person','wa.me/2347086865133','Ask Mikee AI',"import('/assets/assistant.js')",'Call Mikee Gadget','tel:+2347086865133',"role','menu'","Escape"])assert.ok(l.includes(s),s);
});
test('every new order emails the owner straight away, with phone and WhatsApp to follow up',async()=>{
 const {buildEmail}=await import('../commerce/notifications.mjs');
 const o={reference:'MGP2-'+'a'.repeat(32),amount_ngn:846000,payment_provider:'bank_transfer',delivery_method:'store_pickup',customer:{firstName:'Ada',lastName:'O',phone:'08031234567',email:'ada@example.com'},shop_order_items:[{sku:'iphone-15-pro-max|256GB',quantity:1,unit_price_ngn:846000,product_snapshot:{model:'iPhone 15 Pro Max',capacity:'256GB'}}]};
 const m=buildEmail('admin_new_order',o);
 assert.match(m.message.subject,/New order AAAAAAAA — ₦846,000 — bank transfer/);
 assert.match(m.message.html,/wa\.me\/2348031234567/);assert.match(m.message.text,/waiting for the money/);
 const create=readFileSync('api/shop/create.mjs','utf8');assert.equal((create.match(/notifyOrder\(db,result\.reference,\['admin_new_order'\]\)/g)||[]).length,3,'bank transfer, Pay Small Small and Paystack');
});
test('owner alerts still send before the domain is verified (Resend test sender, owner address only)',async()=>{
 process.env.RESEND_API_KEY='re_test';const {sendEmail,ADMIN_NOTIFY}=await import('../commerce/email.mjs');const froms=[];
 const fetcher=async(u,o)=>{const b=JSON.parse(o.body);froms.push(b.from);return froms.length===1?{ok:false,status:403,json:async()=>({message:'The mikeegadget.com.ng domain is not verified.'})}:{ok:true,json:async()=>({id:'x1'})};};
 assert.equal((await sendEmail({to:ADMIN_NOTIFY(),subject:'s',html:'h',text:'t'},fetcher)).status,'accepted');assert.match(froms[1],/onboarding@resend\.dev/);
 froms.length=0;assert.equal((await sendEmail({to:'customer@example.com',subject:'s',html:'h',text:'t'},fetcher)).status,'failed','customers never get the test sender');
 delete process.env.RESEND_API_KEY;
});
test('admin tabs wrap on laptops so every section is reachable',()=>{assert.match(readFileSync('assets/admin.css','utf8'),/@media \(min-width:760px\)\{\.adm-tabs\{flex-wrap:wrap;overflow:visible\}\}/);});
