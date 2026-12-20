import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const location=process.env.TAILWIND_MODULE||require.resolve('tailwindcss');
const {compile}=require(location);
const root=path.dirname(path.dirname(location));
const input=await fs.readFile('ui/tailwind.css','utf8');
const compiler=await compile(input,{base:process.cwd(),loadStylesheet:async(id,base)=>{const file=id==='tailwindcss'?path.join(root,'index.css'):path.resolve(base,id);return {path:file,base:path.dirname(file),content:await fs.readFile(file,'utf8')};}});
// The source is trusted project HTML/JS; candidate extraction covers literal class names.
const candidates=new Set();for(const name of await fs.readdir('public')){if(!/\.(html|js)$/.test(name))continue;const s=await fs.readFile(path.join('public',name),'utf8');for(const match of s.matchAll(/[\w!:@/.[\]#%+-]+/g))candidates.add(match[0]);}
await fs.writeFile('public/tailwind.css',compiler.build([...candidates]));
