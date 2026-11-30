import {showDeposit} from './storefront-ui.mjs';
import {mergeLiveCatalogue} from '../commerce/catalogue-live.mjs';
import {searchCatalogue,searchScore} from '../commerce/search.mjs';
import {card,media,priceText,escape,activateImages,listable} from './storefront-ui.mjs';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search);
activateImages();
const menu=document.querySelector('.menu-toggle'), navigation=$('home-navigation');
const closeMenu=()=>{navigation?.classList.remove('open');menu?.setAttribute('aria-expanded','false');};
menu?.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));navigation.classList.toggle('open',open);});
navigation?.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();if($('searchResults')){$('searchResults').hidden=true;$('homePhoneSearch').setAttribute('aria-expanded','false');}}});
const dots=[...document.querySelectorAll('.carousel-dot')],slides=[...document.querySelectorAll('.hero-slide')];
dots.forEach((button,index)=>button.addEventListener('click',()=>{slides.forEach((slide,i)=>{slide.hidden=i!==index;slide.classList.toggle('active',i===index);});dots.forEach((dot,i)=>{dot.setAttribute('aria-pressed',String(i===index));dot.classList.toggle('active',i===index);});const img=slides[index].querySelector('img');if(img.dataset.src){img.src=img.dataset.src;delete img.dataset.src;}}));
import './category-carousel.js';
if($('productGrid')) {
 const filterIds=['searchInput','categoryFilter','budgetFilter','brandFilter','conditionFilter','storageFilter','seriesFilter','connectivityFilter','colourFilter','sortFilter'];
 let catalog,loading,limit=8,featured=($('productGrid').dataset.featured||'').split(',').filter(Boolean),method=['outright','easy','swap'].includes(params.get('method'))?params.get('method'):'',searchVersion=0;
 let planSettings;
 import('./iphone-plan.js').then(async ({config})=>{
  planSettings=await config();
  if(!planSettings.enabled)return;
  const tag=document.querySelector('[data-easybuy-tag]');
  if(tag)tag.hidden=false;
  const chooser=document.querySelector('#ways a[href="/financing/"] p');
  if(chooser)chooser.textContent='Choose EasyBuy for iPhones and finish in store, or pay through Credit Direct.';
  if(catalog)render();
 }).catch(()=>{});
 const match=(item,term)=>searchScore(item,term)>=0;
 function loadCatalog(){if(catalog)return Promise.resolve(catalog);if(!loading)loading=fetch('/assets/store-catalog.json').then(r=>{if(!r.ok)throw new Error('Catalogue unavailable');return r.json();}).then(async data=>{try{const [response,settings]=await Promise.all([fetch('/api/shop/catalog'),fetch('/api/shop/settings').then(r=>r.ok?r.json():null).catch(()=>null)]);if(response.ok)data=mergeLiveCatalogue(data,await response.json());if(Array.isArray(settings?.featuredProducts)&&settings.featuredProducts.length)featured=settings.featuredProducts;}catch{}catalog=data.filter(listable).map(item=>({...item,series:item.series||(item.brand==='Samsung'?(item.model.match(/(?:S|A)\d+|Z (?:Fold|Flip)\s*\d+/i)?.[0]||''):'')}));const scope=document.body.dataset.categoryScope;const series=[...new Set(catalog.filter(p=>!scope||p.category===scope).map(p=>p.series).filter(Boolean))];$('seriesFilter').replaceChildren(new window.Option('All series',''),...series.map(s=>new window.Option(/^\d+$|^X$/.test(s)?'iPhone '+s:s,s)));if(params.get('series'))$('seriesFilter').value=params.get('series');return catalog;}).catch(e=>{loading=null;throw e;});return loading;}
 function purchaseLink(item){if(method==='outright'){const url=new URL(item.route,location.origin);url.searchParams.set('method','outright');const variant=item.variants.find(v=>v.price>0);if(variant)url.searchParams.set('storage',variant.storage);return url.pathname+url.search;}if(!method||!item.variants.some(v=>Number.isFinite(v.price))||!['iphones','wifi-only','samsung','pixel'].includes(item.category))return item.route;const variant=item.variants.find(v=>v.price)||item.variants[0];const q=new URLSearchParams({phone:`${item.slug}|${variant.storage}`});if(method==='swap')q.set('purchase','swap');if(method==='easy')return '/financing/?'+new URLSearchParams({sku:`${item.slug}|${variant.storage}`});const condition=$('conditionFilter').value;if(condition)q.set('condition',condition);return method==='swap'?`/swap/?target=${encodeURIComponent(`${item.slug}|${variant.storage}`)}`:method==='easy'?`/easybuy/?${q}`:item.route+'?storage='+encodeURIComponent(variant.storage);}
 function applyLinks(root,items){root.querySelectorAll('[data-model]').forEach(el=>{const item=items.find(p=>p.slug===el.dataset.model);if(!item)return;
 if(planSettings?.enabled && method!=='outright'){
  showDeposit(el,item.variants.map(v=>({...item,...v,sku:v.sku||item.slug+'|'+v.storage})),planSettings);
 }
 el.querySelectorAll('.store-photo, h3 a, .store-view').forEach(a=>a.href=purchaseLink(item));if(method&&item.variants.some(v=>Number.isFinite(v.price))&&['iphones','wifi-only','samsung','pixel'].includes(item.category))el.querySelector('.store-view').firstChild.textContent=method==='easy'?'Pay Small Small ':method==='swap'?'Swap to this phone ':'Buy Outright ';});}
 function filterItems(){if(document.body.dataset.categoryScope)$('categoryFilter').value=document.body.dataset.categoryScope;if(document.body.dataset.conditionScope)$('conditionFilter').value=document.body.dataset.conditionScope;const [min,max]=$('budgetFilter').value==='all'?[0,Infinity]:$('budgetFilter').value.split('-').map(Number);return catalog.filter(item=>(!$('seriesFilter').value||item.series===$('seriesFilter').value)&&match(item,$('searchInput').value)&&(!$('categoryFilter').value||item.category===$('categoryFilter').value)&&(!$('brandFilter').value||item.brand===$('brandFilter').value)&&(!$('conditionFilter').value||item.conditions.includes($('conditionFilter').value))).map(item=>({...item,variants:item.variants.filter(v=>(!$('connectivityFilter').value||v.connectivity===$('connectivityFilter').value)&&(!$('colourFilter').value||v.color?.split('/').map(c=>c.trim()).includes($('colourFilter').value))&&(!$('storageFilter').value||v.storage.split(/\s*[·—]\s*/)[0]===$('storageFilter').value)&&($('budgetFilter').value==='all'||(Number.isFinite(v.price)&&v.price>=min&&v.price<max)))})).filter(item=>item.variants.length);}
 // With no search or filter applied, the homepage leads with the featured mix; everything else follows.
 function pristine(){return !method&&!document.body.dataset.categoryScope&&!document.body.dataset.conditionScope&&filterIds.every(id=>{const el=$(id);return !el||el.value===(id==='budgetFilter'?'all':id==='sortFilter'?'newest':'');});}
 function render(){let items=searchCatalogue(filterItems(),$('searchInput').value);const sort=$('sortFilter')?.value;const lead=pristine()?featured.map(slug=>items.find(p=>p.slug===slug)).filter(Boolean):[];if(lead.length)items=[...lead,...items.filter(p=>!lead.includes(p))];const count=Math.max(limit,lead.length);/* at least 8 cards, even when fewer devices are featured */if(sort==='low'||sort==='high'){const price=p=>Math.min(...p.variants.map(v=>v.price).filter(x=>x>0));items.sort((a,b)=>sort==='low'?price(a)-price(b):price(b)-price(a));}$('productGrid').innerHTML=items.length?items.slice(0,count).map(card).join(''):'<div class="catalog-empty"><h3>No devices match just yet.</h3><p>Try a different model, storage or budget.</p><button type="button" id="clearEmpty">Clear filters</button></div>';$('resultsCount').textContent=`${items.length} ${items.length===1?'model':'models'} · ${method==='easy'?'EasyBuy selected':method==='swap'?'Swap selected':method==='outright'?'Outright selected':lead.length?'featured first':'newest first'}`;$('showMore').hidden=items.length<=count;activateImages($('productGrid'));applyLinks($('productGrid'),items);document.querySelectorAll('[data-category]').forEach(link=>link.setAttribute('aria-current',String(link.dataset.category===$('categoryFilter').value)));$('clearEmpty')?.addEventListener('click',()=>{$('catalogFilters').reset();});}
 async function update(){try{await loadCatalog();render();}catch{$('resultsCount').textContent='Couldn’t load filters. Your device links still work.';}}
 function selectMethod(){document.querySelectorAll('[data-method]').forEach(link=>link.setAttribute('aria-current',String(link.dataset.method===method)));$('method-note').textContent=method==='easy'?'Pay Small Small selected. Choose a device to compare the two payment plans.':method==='swap'?'Swap selected. Choose the phone you want to upgrade to.':method==='outright'?'Outright selected. Choose your device below.':'Pick a device, then choose your payment.';}
 const urlKeys={searchInput:'q',categoryFilter:'category',brandFilter:'brand',seriesFilter:'series',budgetFilter:'price',conditionFilter:'condition',connectivityFilter:'connectivity',colourFilter:'colour',storageFilter:'storage',sortFilter:'sort'};
 const blank=id=>id==='budgetFilter'?'all':id==='sortFilter'?'newest':'';
 function saveFilters(){const url=new URL(location.href);if(method)url.searchParams.set('method',method);else url.searchParams.delete('method');for(const [id,key]of Object.entries(urlKeys)){const el=$(id);if(!el||el.disabled)continue;if(el.value&&el.value!==blank(id))url.searchParams.set(key,el.value);else url.searchParams.delete(key);}history.replaceState(null,'',url);syncChips();}
 function syncChips(){document.querySelectorAll('[data-chip-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chipCategory===$('categoryFilter').value)));document.querySelectorAll('[data-chip-condition]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chipCondition===$('conditionFilter').value)));}
 document.querySelectorAll('[data-chip-category],[data-chip-condition]').forEach(b=>b.addEventListener('click',()=>{if('chipCategory' in b.dataset)$('categoryFilter').value=b.dataset.chipCategory;else $('conditionFilter').value=$('conditionFilter').value===b.dataset.chipCondition?'':b.dataset.chipCondition;limit=8;saveFilters();update();}));
 for(const id of filterIds)$(id)?.addEventListener('input',()=>{limit=8;saveFilters();update();});
 $('catalogFilters').addEventListener('submit',e=>e.preventDefault());$('catalogFilters').addEventListener('reset',()=>setTimeout(()=>{limit=8;saveFilters();update();},0));
 $('showMore').addEventListener('click',()=>{limit+=8;update();});
 document.querySelectorAll('[data-method]').forEach(link=>link.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();method=link.dataset.method;selectMethod();saveFilters();update();$('products').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}));
 document.querySelectorAll('[data-category]').forEach(link=>link.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;return;e.preventDefault();$('catalogFilters').reset();$('categoryFilter').value=link.dataset.category;limit=8;saveFilters();update();$('products').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}));
 const search=$('homePhoneSearch'),results=$('searchResults');
 document.querySelector('.search-submit')?.addEventListener('click',()=>location.assign('/search/?q='+encodeURIComponent(search.value.trim())));
 search.addEventListener('focus',()=>{loadCatalog().catch(()=>{});if(search.value.trim())runSearch();});
 async function runSearch(){const version=++searchVersion,term=search.value.trim();window.MikeeGadgetPlugTracking?.pushEvent('search',{search_term:term});if(!term){results.hidden=true;search.setAttribute('aria-expanded','false');return;}results.hidden=false;search.setAttribute('aria-expanded','true');results.innerHTML='<p class="search-message">Finding your device…</p>';try{await loadCatalog();if(version!==searchVersion)return;const items=searchCatalogue(catalog,term).slice(0,8);results.innerHTML=items.length?items.map(p=>`<a class="instant-phone" href="${escape(purchaseLink(p))}">${media(p.image,p.model)}<span><strong>${escape(p.model)}</strong><small>${escape(p.variants.map(v=>v.storage).join(' · '))}</small><small>${priceText(p)} · ${escape(p.conditions.join(' / '))}</small></span></a>`).join(''):'<p class="search-message">No match yet. Try a shorter model name or <a href="/search/">browse all products</a>.</p>';activateImages(results);}catch{results.innerHTML='<p class="search-message">Search is taking a break. <a href="/iphones">Browse phones here →</a></p>';}}
 let searchTimer; search.addEventListener('input',()=>{clearTimeout(searchTimer);searchVersion++;searchTimer=setTimeout(runSearch,120);});search.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('a')?.focus();}if(e.key==='Enter'){e.preventDefault();location.assign('/search/?q='+encodeURIComponent(search.value.trim()));}});
 document.addEventListener('click',e=>{if(!e.target.closest('.home-catalog-search')){results.hidden=true;search.setAttribute('aria-expanded','false');}});
 // iPhone Safari: tapping a result first closes the keyboard, the page shifts, and Safari drops the click, so the
 // tap did nothing. Open the result on the touch itself; a finger that moves (scrolling the list) is ignored.
 let tap=null;
 results.addEventListener('touchstart',e=>{const a=e.target.closest('a[href]'),t=e.touches[0];tap=a&&e.touches.length===1?{a,x:t.clientX,y:t.clientY}:null;},{passive:true});
 results.addEventListener('touchmove',e=>{const t=e.touches[0];if(tap&&Math.hypot(t.clientX-tap.x,t.clientY-tap.y)>10)tap=null;},{passive:true});
 results.addEventListener('touchend',e=>{if(!tap)return;const a=e.target.closest('a[href]');if(a===tap.a){e.preventDefault();location.assign(a.href);}tap=null;});
 results.addEventListener('touchcancel',()=>{tap=null;});
 results.addEventListener('keydown',e=>{const links=[...results.querySelectorAll('a')],i=links.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?links.length-1:e.key==='ArrowDown'?Math.min(i+1,links.length-1):i-1;if(next<0)search.focus();else links[next]?.focus();}if(e.key==='Escape'){results.hidden=true;search.setAttribute('aria-expanded','false');search.focus();}});
 if(params.has('q')){search.value=params.get('q');$('searchInput').value=params.get('q');}
 if(document.body.dataset.categoryScope){$('categoryFilter').value=document.body.dataset.categoryScope;$('categoryFilter').disabled=true;}
 if(document.body.dataset.conditionScope){$('conditionFilter').value=document.body.dataset.conditionScope;}
 for(const [id,key]of Object.entries(urlKeys)){const el=$(id);if(!el||id==='searchInput'||id==='seriesFilter'||!params.get(key))continue;if(id==='categoryFilter'&&document.body.dataset.categoryScope)continue;el.value=params.get(key);}
 if([...Object.values(urlKeys)].some(k=>!['q','category','sort'].includes(k)&&params.has(k))){const more=document.querySelector('.more-filters');if(more)more.open=true;}
 syncChips();selectMethod();
 if(Object.values(urlKeys).some(k=>params.has(k))||method||document.body.dataset.categoryScope||document.body.dataset.pageType!=='home'||location.pathname.startsWith('/search'))update();
 else if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){update();observer.disconnect();}},{rootMargin:'250px'});observer.observe($('products'));}
}

const categoryGrid=document.querySelector('.category-products .product-grid');
if(categoryGrid){
 import('./iphone-plan.js').then(async({config})=>{
  const settings=await config();
  if(!settings.enabled)return;
  const response=await fetch('/api/shop/catalog');
  if(!response.ok)return;
  const rows=await response.json();
  for(const card of categoryGrid.querySelectorAll('[data-model]')){
   showDeposit(card,rows.filter(v=>v.slug===card.dataset.model),settings);
  }
 }).catch(()=>{});
}
