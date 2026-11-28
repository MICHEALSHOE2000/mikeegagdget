// Builds /item/index.html: one product page that reads the product from the database at view time, so products
// added by the Store Assistant have a working page immediately, without a new deployment. It reuses the finished
// cart page as its template so the header, footer, fonts and analytics match the rest of the site.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const src=readFileSync(new URL('../cart/index.html',import.meta.url),'utf8');
const main=`<main id="main" class="store-section shopping-page item-page"><div class="mg-item" id="item-root" aria-live="polite"><p class="mg-item-loading">Loading product…</p></div></main>`;
let html=src.replace(/<main id="main"[\s\S]*?<\/main>/,main)
 .replace(/<title>[^<]*<\/title>/,'<title>Product | Mikee Gadget Plug</title>')
 .replace(/<link rel="canonical"[^>]*>/,'<link rel="canonical" href="https://www.mikeegadget.com.ng/item/">')
 .replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="noindex,follow">') // rendered in the browser; search pages for these products are a later step
 .replace(/<script[^>]*src="\/assets\/(storefront|shopping|deals)\.js"[^>]*><\/script>\s*/g,'');
if(html===src||!html.includes('id="item-root"'))throw Error('Item page template changed: cart page structure not found.');
html=html.replace('</body>','<link rel="stylesheet" href="/assets/item.css"><script type="module" src="/assets/item.js"></script>\n</body>');
mkdirSync(new URL('../item/',import.meta.url),{recursive:true});
writeFileSync(new URL('../item/index.html',import.meta.url),html);
console.log('Item page written: /item/<slug> reads products from the database.');
