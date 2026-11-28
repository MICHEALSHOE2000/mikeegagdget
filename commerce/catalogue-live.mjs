export function mergeLiveCatalogue(items,rows){
 if(!Array.isArray(rows))return items;
 const merged=items.map(item=>{
  const current=rows.filter(v=>v.slug===item.slug);if(!current.length)return item;
  return {...item,image:current.find(v=>v.image)?.image||item.image,conditions:[...new Set(current.map(v=>v.condition))],variants:current.map(v=>({...v,color:(v.colors||[]).join('/')}))};
 });
 // Products added by the Store Assistant exist only in the database: list them too, linking to their live page.
 const known=new Set(items.map(i=>i.slug)),added=new Map();
 for(const v of rows){if(!v.dynamic||!v.slug||known.has(v.slug))continue;if(!added.has(v.slug))added.set(v.slug,[]);added.get(v.slug).push(v);}
 for(const [slug,variants] of added){const first=variants[0];
  merged.push({slug,model:first.model,brand:first.brand||'',category:first.category||'other',image:variants.find(v=>v.image)?.image||'/images/store/mikee-shop-720.webp',route:'/item/'+slug,series:'',conditions:[...new Set(variants.map(v=>v.condition).filter(Boolean))],dynamic:true,
   variants:variants.map(v=>({...v,color:(v.colors||[]).join('/')}))});}
 return merged;
}
