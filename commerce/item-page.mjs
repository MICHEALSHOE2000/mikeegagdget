// Options for a database-driven product page: whatever attributes the variants actually have (storage, size,
// colour, condition), in that order, each listed once.
const KEYS=[['storage','Storage'],['size','Size'],['color','Colour'],['condition','Condition']];
const val=(v,k)=>k==='condition'?(v.condition||''):(v.attributes?.[k]||(k==='storage'&&!v.dynamic?v.capacity||'':''));
export function itemOptions(rows){
 return KEYS.map(([key,label])=>({key,label,values:[...new Set(rows.map(v=>val(v,key)).filter(Boolean))]})).filter(o=>o.values.length>1||(o.values.length===1&&o.key!=='condition'&&rows.length>1));
}
export function pickVariant(rows,chosen){
 return rows.find(v=>Object.entries(chosen).every(([k,x])=>!x||val(v,k)===x))||null;
}
