// Normalize the retired business contact in deployable text files only.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
const excluded = new Set(['.git','node_modules','.vercel','tests','docs','supabase','dist']);
const extensions = new Set(['.html','.js','.mjs','.json','.jsonl','.css','.xml','.txt','.template','.webmanifest','.svg']);
const pattern = /708([ \u00a0\u202f().-]*)686([ \u00a0\u202f().-]*)5133/g;
async function scan(dir) {
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    if (excluded.has(entry.name) || entry.name.startsWith('.') || /lock\.json$/.test(entry.name)) continue;
    const path=join(dir,entry.name);
    if (entry.isDirectory()) await scan(path);
    else if (entry.isFile() && extensions.has(extname(path)) && path !== 'scripts/normalize-contact.mjs') {
      const original=await readFile(path,'utf8');
      const updated=original.replace(pattern,(_,a,b)=>'903'+a+'792'+b+'5799');
      if(updated!==original) { await writeFile(path,updated); console.log('Contact updated:',path); }
    }
  }
}
await scan('.');
