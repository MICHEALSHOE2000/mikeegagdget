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
