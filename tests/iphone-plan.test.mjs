import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,defaults,schedule,ngn,eligible,assertSameQuote,phoneNumber} from '../commerce/iphone-plan.mjs';
import {pricedVariant} from '../commerce/deals.mjs';
import {planSettings,validatePdf} from '../api/_iphone-plan.mjs';
import {PDFDocument} from 'pdf-lib';
test('all six whole-naira examples and final payment absorb rounding',()=>{
 for(const [m,f,regular,last] of [[1,'monthly',658800,658800],[1,'weekly',164700,164700],[2,'monthly',384300,384300],[2,'weekly',96100,95900],[3,'monthly',292800,292800],[3,'weekly',73200,73200]]){
  const q=calculate(1098000,defaults,m,f);assert.equal(q.deposit,54900000);assert.equal(q.regular,regular*100);assert.equal(q.last,last*100);assert.equal(schedule(q,'2028-01-31').reduce((a,r)=>a+r.expected,q.deposit),q.total);
 }
 assert.deepEqual(schedule(calculate(1098000,defaults,3,'monthly'),'2028-01-31').map(r=>r.due),['2028-02-29','2028-03-31','2028-04-30']);assert(!ngn(123456).includes('.'));
});
test('authoritative prices, changed settings and SKU eligibility',()=>{
 const v=pricedVariant({sku:'iphone-13|128GB',price_ngn:1200000,enabled:true,product_data:{brand:'Apple',category:'wifi-only',slug:'iphone-13'}},true);
 assert(eligible(v,defaults));assert(!eligible({...v,category:'ipads'},defaults));assert(!eligible({...v,enabled:false},defaults));assert(!eligible(v,{...defaults,allowlist:[v.slug]}));
 const old=calculate(v.price,defaults,2,'monthly');assert.equal(old.price,108000000);
 assert.throws(()=>assertSameQuote(old,calculate(v.price+1,defaults,2,'monthly')));
 assert.throws(()=>assertSameQuote(old,calculate(v.price,{...defaults,deposit_bps:4500,rate_bps:1500},2,'monthly')));
 for(const args of [[0,defaults,2,'monthly'],[100,defaults,4,'weekly'],[100,defaults,1,'daily']])assert.throws(()=>calculate(...args));
 assert.equal(phoneNumber('08012345678'),'+2348012345678');
});
test('production defaults off and PDF content is parsed',async()=>{
 assert.equal((await planSettings()).enabled,false);
 const doc=await PDFDocument.create();doc.addPage();const bytes=await doc.save();
 assert.equal((await validatePdf(Buffer.from(bytes).toString('base64'))).length,bytes.length);
 await assert.rejects(()=>validatePdf(Buffer.from('%PDF-invalid%%EOF').toString('base64')));
});
