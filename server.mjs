import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {scheduledIg} from './instagram.mjs';
import {route} from './router.mjs';
const root=dirname(fileURLToPath(import.meta.url)), data=process.env.PAUTA_DATA||resolve(root,'data'), port=Number(process.env.PORT||4173);
await mkdir(data,{recursive:true});const db=new DatabaseSync(resolve(data,'pauta.sqlite'));db.exec('PRAGMA journal_mode=WAL');
const DB={async batch(stmts){db.exec("BEGIN");try{let result=stmts.map(s=>s.run());db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}},prepare(sql){let s=db.prepare(sql);function bound(args){return {run:()=>({meta:{changes:s.run(...args).changes}}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})}}return {...bound([]),bind:(...args)=>bound(args)}}};
const FILES={async put(key,bytes){let f=resolve(data,'files',key);await mkdir(dirname(f),{recursive:true});await writeFile(f,new Uint8Array(bytes))},async get(key){try{return {body:await readFile(resolve(data,'files',key))}}catch{return null}}};
const mime={'.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.jpg':'image/jpeg'};
http.createServer(async(req,res)=>{try{let url=new URL(req.url,'http://'+req.headers.host),chunks=[],length=0;for await(let c of req){length+=c.length;if(length>26214400){res.writeHead(413).end();return}chunks.push(c)}let r=await route(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),{...process.env,DB,FILES},async path=>{const f=resolve(root,'dist','.'+path);if(!f.startsWith(resolve(root,'dist')+sep)||path.startsWith('/server/')||!mime[extname(f)])return new Response(null,{status:404});try{return new Response(await readFile(f),{headers:{'Content-Type':mime[extname(f)],'Cache-Control':'private,no-store'}})}catch{return new Response(null,{status:404})}});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.writeHead(500).end()}}).listen(port,'127.0.0.1',()=>console.log('Pauta em http://127.0.0.1:'+port));

if(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET){const run=()=>scheduledIg({...process.env,DB,FILES}).catch(()=>console.error('Sincronização agendada indisponível.'));setInterval(run,15*60000).unref()}
