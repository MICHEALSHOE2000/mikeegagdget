import {config} from './iphone-plan.js';
import {mountPlanAdmin} from './admin-iphone-plan.mjs';
const root=document.getElementById('preview');
try{if((await config()).preview)await mountPlanAdmin(root,null,true);else root.textContent='Preview unavailable.';}catch{root.textContent='Preview unavailable.';}
