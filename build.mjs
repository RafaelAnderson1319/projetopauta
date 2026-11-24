import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
const files=['index.html','app.js','style.css',...(await readdir('dist/assets')).map(n=>'assets/'+n)],assets={};
for(const f of files)assets['/'+f]=[(await readFile('dist/'+f)).toString('base64'),f.endsWith('.ttf')?'font/ttf':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.png')?'image/png':f.endsWith('.txt')?'text/plain':f.endsWith('.jpg')?'image/jpeg':f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'];
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',(await readFile('api.mjs','utf8'))+'\nconst assets='+JSON.stringify(assets)+';\nexport default {async fetch(req,env){let p=new URL(req.url).pathname;if(p.startsWith("/api/"))return api(req,env);let f=assets[p==="/"?"/index.html":p];return f?new Response(Uint8Array.from(atob(f[0]),c=>c.charCodeAt(0)),{headers:{"Content-Type":f[1]}}):new Response("Não encontrado",{status:404})}};');
