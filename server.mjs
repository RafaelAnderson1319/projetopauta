import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {api} from './api.mjs';
const root=dirname(fileURLToPath(import.meta.url)), data=process.env.PAUTA_DATA||resolve(root,'data'), port=Number(process.env.PORT||4173);
await mkdir(data,{recursive:true});const db=new DatabaseSync(resolve(data,'pauta.sqlite'));db.exec('PRAGMA journal_mode=WAL');
const DB={prepare(sql){let s=db.prepare(sql);function bound(args){return {run:()=>({meta:{changes:s.run(...args).changes}}),first:()=>s.get(...args)}}return {...bound([]),bind:(...args)=>bound(args)}}};
const FILES={async put(key,bytes){let f=resolve(data,'files',key);await mkdir(dirname(f),{recursive:true});await writeFile(f,new Uint8Array(bytes))},async get(key){try{return {body:await readFile(resolve(data,'files',key))}}catch{return null}}};
const mime={'.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.jpg':'image/jpeg'};
http.createServer(async(req,res)=>{try{let url=new URL(req.url,'http://'+req.headers.host);if(url.pathname.startsWith('/api/')){let chunks=[],length=0;for await(let c of req){length+=c.length;if(length>26214400){res.writeHead(413).end();return}chunks.push(c)}let r=await api(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),{DB,FILES});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return}
let path=resolve(root,'dist','.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));if(!path.startsWith(resolve(root,'dist')+sep)||!mime[extname(path)]||path.includes(sep+'server'+sep))throw Error();let b=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]});res.end(b)}catch{res.writeHead(404).end()}}).listen(port,'127.0.0.1',()=>console.log('Pauta disponível em http://127.0.0.1:'+port));
