// Product page for products added by the Store Assistant (/item/<slug>). Everything shown comes from the same
// database the cart and checkout use (/api/shop/catalog), so the price here is the price charged.
import {addToCart} from '../commerce/cart.mjs';
import {showAddedToCart} from './cart-ui.mjs';
import {escape,money,stockLabel,purchasableVariant} from './storefront-ui.mjs';
import {itemOptions,pickVariant} from '../commerce/item-page.mjs';
const root=document.getElementById('item-root');
const slug=decodeURIComponent((location.pathname.match(/^\/item\/([^/?#]+)/)||[])[1]||new URLSearchParams(location.search).get('p')||'');
function notFound(){root.innerHTML=`<div class="mg-item-missing"><h1>This product isn’t available</h1><p>It may have sold out or been removed.</p><a class="btn btn-primary" href="/shop/">See all products</a></div>`;document.title='Product not available | Mikee Gadget Plug';}
async function start(){
 if(!/^[a-z0-9-]{1,90}$/.test(slug))return notFound();
 let rows;try{const r=await fetch('/api/shop/catalog');if(!r.ok)throw 0;rows=(await r.json()).filter(v=>v.slug===slug&&v.enabled!==false&&v.price>0);}catch{root.innerHTML='<p>We couldn’t load this product. Check your connection and refresh.</p>';return;}
 if(!rows.length)return notFound();
 const name=rows[0].model,options=itemOptions(rows),chosen=Object.fromEntries(options.map(o=>[o.key,o.values[0]]));
 document.title=`${name} | Mikee Gadget Plug`;
 const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=`Buy ${name} from Mikee Gadget Plug. Pay with card, bank transfer or Pay Small Small. Delivery nationwide.`;
 function render(){
  const v=pickVariant(rows,chosen),ok=purchasableVariant(v),stock=stockLabel(v);
  root.innerHTML=`<nav class="mg-item-crumbs"><a href="/">Home</a> › <a href="/shop/">Shop</a> › <span>${escape(name)}</span></nav>
  <div class="mg-item-grid"><div class="mg-item-media">${v?.image?`<img src="${escape(v.image)}" alt="${escape(name)}">`:`<div class="mg-item-placeholder" aria-hidden="true">${escape(name.slice(0,1))}</div>`}</div>
  <div class="mg-item-info"><p class="mg-item-cat">${escape(v?.brand||'')}</p><h1>${escape(name)}</h1>
   <p class="mg-item-price">${v?money(v.price):'Choose an option'}</p>${stock?`<p class="mg-item-stock">${escape(stock)}</p>`:''}${v?.condition?`<p class="mg-item-cond">${escape(v.condition)}</p>`:''}
   ${options.map(o=>`<fieldset class="mg-item-opt"><legend>${escape(o.label)}</legend>${o.values.map(val=>`<button type="button" class="mg-item-chip${chosen[o.key]===val?' is-on':''}" data-opt="${escape(o.key)}" data-val="${escape(val)}" aria-pressed="${chosen[o.key]===val}">${escape(val)}</button>`).join('')}</fieldset>`).join('')}
   <div class="mg-item-actions"><button type="button" class="btn btn-primary" data-buy ${ok?'':'disabled'}>Buy now</button><button type="button" class="btn btn-outline" data-cart ${ok?'':'disabled'}>Add to cart</button></div>
   ${ok?'':'<p class="mg-item-note">This option isn’t available right now.</p>'}
   <p class="mg-item-note">Pay with card or bank transfer at checkout. Pickup in Computer Village, Ikeja, or delivery nationwide.</p></div></div>`;
 }
 root.addEventListener('click',e=>{
  const c=e.target.closest('[data-opt]');if(c){chosen[c.dataset.opt]=c.dataset.val;render();return;}
  const v=pickVariant(rows,chosen);if(!purchasableVariant(v))return;
  if(e.target.closest('[data-cart]')){addToCart(localStorage,{sku:v.sku,color:'',quantity:1});showAddedToCart({...v,storage:v.storage==='Standard'?'':v.storage,quantity:1});}
  if(e.target.closest('[data-buy]')){addToCart(localStorage,{sku:v.sku,color:'',quantity:1});location.href='/checkout/';}
 });
 render();
}
start();
