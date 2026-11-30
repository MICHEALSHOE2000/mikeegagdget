import {purchasable} from './variant-selection.mjs';

export const defaults = Object.freeze({enabled:false,deposit_bps:5000,rate_bps:2000,durations:[1,2,3],frequencies:['weekly','monthly'],allowlist:[],revision:1});
export const termsVersion='iphone-plan-v1';
export const ngn=kobo=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:0,maximumFractionDigits:0}).format(kobo/100);
export const today=()=>new Date(Date.now()+3600000).toISOString().slice(0,10);
export function validDate(s){return typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;}
export function phoneNumber(value){
 const digits=String(value||'').replace(/[ ()-]/g,'').replace(/^\+234|^234/,'0');
 if(!/^0[789][01]\d{8}$/.test(digits))throw Error('Enter a valid Nigerian mobile number.');
 return '+234'+digits.slice(1);
}
export function settingsValid(s){
 return s && typeof s.enabled==='boolean' && Number.isInteger(s.deposit_bps) && s.deposit_bps>0 && s.deposit_bps<10000 && Number.isInteger(s.rate_bps) && s.rate_bps>=0 && s.rate_bps<=10000 &&
 [[s.durations,[1,2,3]],[s.frequencies,['weekly','monthly']]].every(([a,b])=>Array.isArray(a)&&a.length&&a.every(x=>b.includes(x))&&new Set(a).size===a.length) &&
 Array.isArray(s.allowlist)&&s.allowlist.length<=1000&&s.allowlist.every(x=>typeof x==='string'&&x.length>0&&x.length<=250);
}
export function eligible(v,s){
 return v?.brand==='Apple' && ['iphones','wifi-only'].includes(v.category) && v.enabled===true && purchasable(v) && v.stockQty!==0 && Number.isSafeInteger(v.price) &&
 (!s.allowlist.length || s.allowlist.includes(v.sku));
}
export function calculate(price,s,months,frequency){
 if(!Number.isSafeInteger(price)||price<=0||price>100000000||!settingsValid(s)||!s.durations.includes(months)||!s.frequencies.includes(frequency))throw Error('This plan is unavailable.');
 const priceK=price*100, deposit=Math.round(priceK*s.deposit_bps/10000), balance=priceK-deposit;
 const interest=Math.round(balance*s.rate_bps*months/10000), repayable=balance+interest;
 const count=months*(frequency==='weekly'?4:1);
 // A single instalment is also the final instalment. It always equals the exact balance plus interest.
 const regular=count===1?repayable:Math.ceil(repayable/(count*10000))*10000;
 const last=repayable-regular*(count-1);
 if(last<=0||balance<=0||deposit<=0)throw Error('This price is too low for the selected schedule.');
 return {price:priceK,deposit,balance,interest,repayable,count,regular,last,adjustment:regular-last,total:deposit+repayable,months,frequency,deposit_bps:s.deposit_bps,rate_bps:s.rate_bps};
}
export function schedule(q,start){
 if(!validDate(start))throw Error('Choose a valid agreement date.');
 const anchor=new Date(start+'T00:00:00Z');
 return Array.from({length:q.count},(_,i)=>{
  const d=new Date(anchor);
  if(q.frequency==='weekly')d.setUTCDate(d.getUTCDate()+7*(i+1));
  else {d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i+1);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));d.setUTCDate(Math.min(anchor.getUTCDate(),end.getUTCDate()));}
  return {seq:i+1,due:d.toISOString().slice(0,10),expected:i+1===q.count?q.last:q.regular};
 });
}
export function deviceSummary(v){return Object.fromEntries(['sku','slug','model','capacity','storage','condition','image','originalPrice','price','deal','category','brand','connectivity'].map(k=>[k,v[k]??null]));}
export function assertSameQuote(a,b){if(!a||Object.keys(b).some(k=>a[k]!==b[k]))throw Error('The price or plan changed. Review the updated amounts.');}
