const igEnc=new TextEncoder();
const igHash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',igEnc.encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
const igJson=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const dayMs=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
const cfg=e=>Boolean(e.INSTAGRAM_APP_ID&&e.INSTAGRAM_APP_SECRET);
const graph=(env,path,api='facebook')=>'https://graph.'+(api==='instagram'?'instagram.com':'facebook.com')+'/'+(env.INSTAGRAM_GRAPH_VERSION||'v27.0')+'/'+path;
const scopes='instagram_business_basic,instagram_business_manage_insights';
const defs=[
'CREATE TABLE IF NOT EXISTS ig_connections(owner TEXT,p TEXT,ig TEXT,secret TEXT,expires INTEGER,status TEXT,until_ts INTEGER DEFAULT 0,lease INTEGER DEFAULT 0,identity TEXT,day TEXT,cursor TEXT,PRIMARY KEY(owner,p),UNIQUE(owner,ig))',
'CREATE TABLE IF NOT EXISTS ig_oauth(nonce TEXT PRIMARY KEY,owner TEXT,p TEXT,expiry INTEGER)',
'CREATE TABLE IF NOT EXISTS ig_records(owner TEXT,p TEXT,kind TEXT,k TEXT,value TEXT,PRIMARY KEY(owner,p,kind,k),FOREIGN KEY(owner,p) REFERENCES ig_connections(owner,p) ON DELETE CASCADE)',
'CREATE TABLE IF NOT EXISTS ig_logs(owner TEXT,p TEXT,ts INTEGER,msg TEXT,PRIMARY KEY(owner,p,ts))',
'CREATE TABLE IF NOT EXISTS ig_publications(owner TEXT,p TEXT,post TEXT,container TEXT,status TEXT,detail TEXT,lease INTEGER DEFAULT 0,created INTEGER,updated INTEGER,published_id TEXT,PRIMARY KEY(owner,p,post))'];
async function initIg(db){for(const sql of defs)await db.prepare(sql).run()}
const sql=(db,q,...a)=>db.prepare(q).bind(...a);
const rows=async(db,q,...a)=>(await sql(db,q,...a).all()).results;
async function secret(env,value,decode=false){if(!env.PAUTA_TOKEN_KEY&&!env.INSTAGRAM_APP_SECRET)throw Error('Configure a chave do servidor.');const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',igEnc.encode('pauta/ig/'+(env.PAUTA_TOKEN_KEY||env.INSTAGRAM_APP_SECRET))),{name:'AES-GCM'},false,['encrypt','decrypt']);const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));const b64=x=>btoa(String.fromCharCode(...new Uint8Array(x)));if(decode){let [iv,msg]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},key,bytes(msg)))}const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,igEnc.encode(value)))}
async function meta(url,params={},options={}){
 const u=new URL(url);
 for(const [k,v] of Object.entries(params))if(v!=null)u.searchParams.set(k,v);
 const headers=new Headers(options.headers);
 const bearer=headers.get('Authorization');
 if(bearer?.startsWith('Bearer ')){u.searchParams.set('access_token',bearer.slice(7));headers.delete('Authorization')}
 let res;
 try{res=await fetch(u,{...options,headers,redirect:'follow',signal:AbortSignal.timeout(18000)})}
 catch(e){const err=new Error('Falha de comunicação entre o servidor e a Meta.');err.diagnostic=e.name==='TimeoutError'?'tempo limite':'falha de rede ou redirecionamento';console.error('instagram_transport',{kind:err.diagnostic,host:u.hostname});throw err}
 const raw=await res.text();let v;
 try{v=JSON.parse(raw)}catch{const err=new Error('A Meta retornou uma resposta inesperada.');err.diagnostic='HTTP '+res.status+'; resposta sem JSON';console.error('instagram_protocol',{status:res.status,host:u.hostname});throw err}
 if(!res.ok||v.error||v.error_type){
 const failure=v.error||v,code=Number(failure.code||failure.error_code)||null;
 const err=new Error(code===190?'Autorização recusada pela Meta.':code===200||code===10?'Permissão insuficiente para consultar a conta.':'A Meta não disponibilizou o dado solicitado.');
 err.code=code;err.limited=res.status===429||[4,17,32,613,80002].includes(code);
 err.delay=Math.max(900,Number(res.headers.get('Retry-After'))||0)*1000;
 err.diagnostic='HTTP '+res.status+(code?'; código '+code:'')+(Number.isInteger(failure.error_subcode)?'; subcódigo '+failure.error_subcode:'');
 console.error('instagram_api',{status:res.status,code,subcode:failure.error_subcode||null,host:u.hostname});
 throw err;
 }
 return v;
}
const authHeader=t=>({headers:{Authorization:'Bearer '+t}});
async function mediaSignature(env,value){const raw=env.PAUTA_TOKEN_KEY||env.INSTAGRAM_APP_SECRET;if(!raw)throw Error('Configure a chave do servidor.');const key=await crypto.subtle.importKey('raw',igEnc.encode(raw),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,igEnc.encode(value))),b=>b.toString(16).padStart(2,'0')).join('')}
const mimeFor=n=>/\.png$/i.test(n)?'image/png':/\.webp$/i.test(n)?'image/webp':/\.jpe?g$/i.test(n)?'image/jpeg':/\.mp4$/i.test(n)?'video/mp4':/\.mov$/i.test(n)?'video/quicktime':'application/octet-stream';
export async function igPublicMedia(req,env){const u=new URL(req.url),owner=u.searchParams.get('o')||'',file=u.searchParams.get('f')||'',name=u.searchParams.get('n')||'',expiry=Number(u.searchParams.get('e')),sig=u.searchParams.get('s')||'',value=[owner,file,name,expiry].join('|');if(!/^[0-9a-f-]{36}$/.test(owner)||!/^[0-9a-f-]{36}$/.test(file)||!Number.isFinite(expiry)||expiry<Date.now()||sig!==await mediaSignature(env,value))return new Response(null,{status:403});const object=await env.FILES.get(owner+'/'+file);return object?new Response(object.body,{headers:{'Content-Type':mimeFor(name),'Cache-Control':'public,max-age=300','Content-Disposition':'inline','X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404})}
async function temporaryMediaURL(req,env,owner,file){const expiry=Date.now()+3600000,value=[owner,file.id,file.name,expiry].join('|'),u=new URL('/api/ig/media',req.url);u.search=new URLSearchParams({o:owner,f:file.id,n:file.name,e:String(expiry),s:await mediaSignature(env,value)});return u.href}
async function waitContainer(env,id,token,interval=5000,maxMs=300000){const started=Date.now();let last={};while(Date.now()-started<maxMs){last=await meta(graph(env,id),{fields:'status_code,status'},authHeader(token));const code=String(last.status_code||'').toUpperCase();if(code==='FINISHED'||code==='PUBLISHED')return {...last,status_code:code};if(code==='ERROR'||code==='EXPIRED'){const reason=String(last.status||code);const error=new Error('A Meta não conseguiu processar a mídia: '+reason);error.containerStatus=code;error.containerDetail=reason;throw error}await new Promise(r=>setTimeout(r,interval))}const error=new Error('A Meta ainda está processando a mídia após 5 minutos. A publicação foi salva e pode ser retomada.');error.containerStatus='TIMEOUT';error.containerDetail=String(last.status||last.status_code||'IN_PROGRESS');throw error}
async function publishContainer(env,ig,id,token){for(let attempt=0;attempt<3;attempt++){try{return await meta(graph(env,ig+'/media_publish'),{creation_id:id},{...authHeader(token),method:'POST'})}catch(e){if(!String(e.diagnostic||'').includes('2207027')||attempt===2)throw e;await new Promise(r=>setTimeout(r,[5000,15000,30000][attempt]))}}}
async function optional(fn){try{return await fn()}catch(e){if([100,10,3006].includes(e.code))return null;throw e}}
function igURL(req){return new URL('/api/ig/callback',req.url).href}
async function exchangeFacebookCode(req,env,code){
 const short=await meta('https://graph.facebook.com/v27.0/oauth/access_token',{
  client_id:env.INSTAGRAM_APP_ID,
  client_secret:env.INSTAGRAM_APP_SECRET,
  redirect_uri:igURL(req),
  code
 });
 let long=short;
 try{
  long=await meta('https://graph.facebook.com/v27.0/oauth/access_token',{
   grant_type:'fb_exchange_token',
   client_id:env.INSTAGRAM_APP_ID,
   client_secret:env.INSTAGRAM_APP_SECRET,
   fb_exchange_token:short.access_token
  });
 }catch{}
 return {
  access_token:long.access_token||short.access_token,
  expires_in:long.expires_in||short.expires_in||5184000
 };
}
async function discoverFacebookInstagram(env,token){
 const accounts=new Map();
 const safe=async fn=>{try{return await fn()}catch{return null}};
 const add=(value,api='facebook')=>{
  const id=value?.user_id||value?.id;
  if(id&&value?.username)accounts.set(String(id),{...value,id:String(id),_api:api});
 };
 const get=(path,params={})=>meta(graph(env,path),params,authHeader(token));
 const getInstagram=(path,params={})=>meta(graph(env,path,'instagram'),params,authHeader(token));
 // O login unificado pode devolver um token de usuário do Instagram. Nesse
 // fluxo a conta autorizada vive em graph.instagram.com e não exige Página.
 const instagramMe=await safe(()=>getInstagram('me',{fields:'id,user_id,username'}));
 if(Array.isArray(instagramMe?.data))for(const account of instagramMe.data)add(account,'instagram');
 else add(instagramMe,'instagram');
 // O Unified Login novo entrega um token de usuário do sistema e publica os
 // ativos escolhidos nesta aresta, sem exigir uma Página do Facebook.
 const assigned=await safe(()=>get('me/assigned_instagram_accounts',{fields:'id,ig_id,username',limit:100}));
 for(const account of assigned?.data||[])add(account);
 const pages=await safe(()=>get('me/accounts',{fields:'instagram_business_account{id,username}',limit:100}));
 for(const page of pages?.data||[])add(page.instagram_business_account);
 const debug=await safe(()=>meta(graph(env,'debug_token'),{
  input_token:token,
  access_token:env.INSTAGRAM_APP_ID+'|'+env.INSTAGRAM_APP_SECRET
 }));
 const targetIds=new Set((debug?.data?.granular_scopes||[]).flatMap(scope=>scope.target_ids||[]).map(String));
 if(debug?.data?.profile_id)targetIds.add(String(debug.data.profile_id));
 if(debug?.data?.user_id)targetIds.add(String(debug.data.user_id));
 for(const id of targetIds){
  add(await safe(()=>getInstagram(id,{fields:'id,user_id,username'})),'instagram');
  add(await safe(()=>get(id,{fields:'id,username'})));
 }
 const businesses=await safe(()=>get('me/businesses',{fields:'id',limit:100}));
 for(const business of businesses?.data||[]){
  for(const edge of ['instagram_business_accounts','owned_instagram_assets']){
   const result=await safe(()=>get(business.id+'/'+edge,{fields:'id,username',limit:100}));
   for(const account of result?.data||[])add(account);
  }
 }
 return [...accounts.values()];
}
async function refreshToken(env,token,api){
 if(api==='instagram')return meta('https://graph.instagram.com/refresh_access_token',{
  grant_type:'ig_refresh_token',
  access_token:token
 });
 return meta('https://graph.facebook.com/v27.0/oauth/access_token',{
  grant_type:'fb_exchange_token',
  client_id:env.INSTAGRAM_APP_ID,
  client_secret:env.INSTAGRAM_APP_SECRET,
  fb_exchange_token:token
 });
}
export async function igRoute(req,env,a,path){const db=env.DB;await initIg(db);const url=new URL(req.url),owner=a.id,profiles=JSON.parse(a.state||'{}').profiles||[],p=url.searchParams.get('p'),valid=profiles.some(x=>x.id===p);
if(path==='ig/data'&&req.method==='GET'){const con=await rows(db,'SELECT p,ig,expires,status,identity,until_ts FROM ig_connections WHERE owner=?',owner),data=await rows(db,'SELECT p,kind,k,value FROM ig_records WHERE owner=? ORDER BY k',owner),logs=await rows(db,'SELECT p,ts,msg FROM ig_logs WHERE owner=? ORDER BY ts DESC LIMIT 60',owner);return igJson({configured:cfg(env),connections:con.map(x=>({...x,identity:JSON.parse(x.identity||'{}')})),data:data.map(x=>({...x,value:JSON.parse(x.value)})),logs})}
if(path==='ig/callback'&&req.method==='GET'){
 const nonce=url.searchParams.get('state')||'';
 const record=await sql(db,'DELETE FROM ig_oauth WHERE nonce=? AND owner=? AND expiry>? RETURNING p',await igHash(nonce),owner,Date.now()).first();
 let reason='A sessão de autorização expirou ou foi cancelada.';
 let stage='troca do código';
 let ok=false;
 if(record&&profiles.some(x=>x.id===record.p)&&url.searchParams.get('code')&&cfg(env)){
  try{
   const token=await exchangeFacebookCode(req,env,url.searchParams.get('code'));
   stage='identificação do perfil';
   const accounts=await discoverFacebookInstagram(env,token.access_token);
   const expected=profiles.find(x=>x.id===record.p);
   const handle=String(expected?.user||expected?.handle||expected?.username||'').replace(/^@/,'').toLowerCase();
   const user=accounts.find(account=>account.username?.toLowerCase()===handle);
   reason=accounts.length?'Você autorizou '+accounts.map(account=>'@'+account.username).join(', ')+', mas selecionou @'+handle+' no Pauta.':'A Meta não concedeu acesso a um ativo do Instagram. Edite a autorização e selecione a conta @'+handle+'.';
   if(!user)throw Error('Perfil autorizado diferente');
   const identity={...user,_api:user._api||'facebook'};
   stage='gravação do vínculo';
   const result=await sql(db,"INSERT INTO ig_connections(owner,p,ig,secret,expires,status,identity) VALUES(?,?,?,?,?,'Conectado',?) ON CONFLICT(owner,p) DO UPDATE SET ig=excluded.ig,secret=excluded.secret,expires=excluded.expires,status='Conectado',identity=excluded.identity,until_ts=0 WHERE ig_connections.lease<?",owner,record.p,String(user.id),await secret(env,token.access_token),Date.now()+token.expires_in*1000,JSON.stringify(identity),Date.now()).run();
   ok=!!result.meta.changes;
   if(ok)await syncIg(env,owner,record.p,'full');
  }catch(e){
   if(e.diagnostic)reason='Falha na '+stage+' ('+e.diagnostic+').';
  }
 }
 if(!ok)return new Response('<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Conectar Instagram</title><main style="max-width:38rem;margin:10vh auto;padding:1rem;font:18px system-ui"><h1>Conectar Instagram</h1><p>'+reason+'</p><a href="/">Voltar ao Pauta</a></main>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 return Response.redirect(url.origin+'/?instagram=conectado',303);
}
if(!valid||req.method!=='POST')return igJson({error:'Perfil indisponível.'},404);
if(path==='ig/token'){
if(!env.PAUTA_TOKEN_KEY&&!env.INSTAGRAM_APP_SECRET)return igJson({error:'Configure a chave de proteção no servidor.'},503);
const body=await req.json(),token=String(body.token||'').trim(),expires=Date.parse(body.expiry+'T23:59:59Z');
if(!token||token.length>8192||!Number.isFinite(expires)||expires<=Date.now())return igJson({error:'Informe um token válido e a data de expiração indicada pela Meta.'},400);
let identity;
try{
 const result=await meta(graph(env,'me','instagram'),{fields:'id,username'},authHeader(token));
 identity=Array.isArray(result.data)?result.data[0]:result;
 identity={...identity,_api:'instagram'};
 if(!identity||!/^\d+$/.test(String(identity.user_id||identity.id))||!identity.username)return igJson({error:'A Meta retornou uma identificação de conta em formato inesperado.'},400);
}catch(e){return igJson({error:'Falha ao identificar a conta. '+(e.code===190?'A Meta recusou o token. Gere um novo token para esta conta.':e.code===200||e.code===10?'Falta permissão para consultar o perfil.':e.limited?'Limite de consultas atingido. Aguarde e tente novamente.':'Não foi possível concluir a chamada à Meta.')+(e.diagnostic?' Detalhe: '+e.diagnostic+'.':Number.isInteger(e.code)?' Código Meta '+e.code+'.':'')},400)}
try{
 const until=Math.floor(Date.now()/1000),since=until-86400;
 await meta(graph(env,String(identity.user_id||identity.id)+'/insights','instagram'),{metric:'reach',period:'day',metric_type:'total_value',since,until},authHeader(token));
}catch(e){return igJson({error:'Conta @'+identity.username+' identificada, mas a consulta de métricas falhou. '+(e.code===200||e.code===10?'Habilite a permissão de insights no aplicativo Meta e gere o token novamente.':e.code===190?'O token foi recusado pela Meta.':e.limited?'Aguarde o limite de consultas liberar.':'A Meta recusou a consulta de alcance.')+(e.diagnostic?' Detalhe: '+e.diagnostic+'.':Number.isInteger(e.code)?' Código Meta '+e.code+'.':'')},400)}

const ig=String(identity.user_id||identity.id),current=await sql(db,'SELECT ig,lease FROM ig_connections WHERE owner=? AND p=?',owner,p).first();
if(current&&(current.ig!==ig||current.lease>Date.now()))return igJson({error:'Aguarde a sincronização ou desconecte a conta anterior antes de trocar.'},409);
if(!body.confirm||body.expected!==ig)return igJson({preview:true,username:identity.username,id:ig});
try{const result=await sql(db,"INSERT INTO ig_connections(owner,p,ig,secret,expires,status,identity) VALUES(?,?,?,?,?,'Conectado',?) ON CONFLICT(owner,p) DO UPDATE SET secret=excluded.secret,expires=excluded.expires,identity=excluded.identity,status='Conectado',until_ts=0 WHERE ig_connections.ig=excluded.ig AND ig_connections.lease<?",owner,p,ig,await secret(env,token),expires,JSON.stringify(identity),Date.now()).run();if(!result.meta.changes)throw Error()}catch{return igJson({error:'Esta conta já está vinculada ou em atualização.'},409)}
return igJson({ok:true})}
if(path==='ig/start'){if(!cfg(env))return igJson({error:'Configure o App ID e o App Secret no ambiente do servidor.'},503);const nonce=crypto.randomUUID()+crypto.randomUUID();await sql(db,'DELETE FROM ig_oauth WHERE expiry<? OR (owner=? AND p=?)',Date.now(),owner,p).run();await sql(db,'INSERT INTO ig_oauth VALUES(?,?,?,?)',await igHash(nonce),owner,p,Date.now()+600000).run();let u=new URL('https://www.facebook.com/dialog/oauth');u.search=new URLSearchParams({client_id:env.INSTAGRAM_APP_ID,config_id:env.INSTAGRAM_CONFIG_ID||'1526810705964130',scope:'instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement,business_management',display:'popup',override_default_response_type:'true',redirect_uri:igURL(req),response_type:'code',state:nonce,prompt:'login'});return igJson({url:u.href})}
if(path==='ig/sync')return igJson(await syncIg(env,owner,p,'full'));
if(path==='ig/publish'){
 const body=await req.json(),workspace=JSON.parse(a.state||'{}'),post=workspace.posts?.find(x=>x.id===body.post&&x.p===p),connection=await sql(db,'SELECT * FROM ig_connections WHERE owner=? AND p=?',owner,p).first(),now=Date.now();
 if(!post||!connection)return igJson({error:'Post ou conexão do Instagram não encontrado.'},404);
 const files=(post.files||[]).filter(f=>/\.(jpe?g|png|webp|mp4|mov)$/i.test(f.name));if(!files.length)return igJson({error:'Anexe ao post uma imagem ou um vídeo compatível antes de publicar.'},400);
 let prior=await sql(db,'SELECT * FROM ig_publications WHERE owner=? AND p=? AND post=?',owner,p,post.id).first();if(prior?.published_id||post.igMedia)return igJson({ok:true,id:prior?.published_id||post.igMedia,message:'Este post já foi publicado. Nenhuma duplicata foi criada.'});
 if(prior?.status==='PUBLISHED')return igJson({ok:true,message:'O container já consta como publicado na Meta. Nenhuma nova publicação foi enviada.'});
 const lock=await sql(db,`INSERT INTO ig_publications(owner,p,post,status,lease,created,updated) VALUES(?,?,?,'STARTING',?,?,?) ON CONFLICT(owner,p,post) DO UPDATE SET lease=excluded.lease,updated=excluded.updated WHERE ig_publications.lease<? AND ig_publications.status!='PUBLISHED' RETURNING *`,owner,p,post.id,now+330000,now,now,now).first();if(!lock)return igJson({error:'Este post já está sendo publicado. Aguarde a conclusão antes de tentar novamente.'},409);
 const token=await secret(env,connection.secret,true),caption=[post.caption,post.tags].filter(Boolean).join('\n\n').slice(0,2200),make=async(params)=>{const v=await meta(graph(env,connection.ig+'/media'),params,{...authHeader(token),method:'POST'});return String(v.id)};
 let creation=prior?.container&&prior.status!=='ERROR'&&prior.status!=='EXPIRED'?prior.container:null;
 try{
  if(!creation&&post.format==='Carrossel'){if(files.length<2||files.length>10)throw Error('Um carrossel precisa ter de 2 a 10 imagens ou vídeos.');const children=[];for(const file of files){const mediaUrl=await temporaryMediaURL(req,env,owner,file),video=/\.(mp4|mov)$/i.test(file.name),id=await make({[video?'video_url':'image_url']:mediaUrl,media_type:video?'VIDEO':'IMAGE',is_carousel_item:'true'});await waitContainer(env,id,token,video?15000:5000);children.push(id)}creation=await make({media_type:'CAROUSEL',children:children.join(','),caption})}
  else if(!creation){const file=files[0],mediaUrl=await temporaryMediaURL(req,env,owner,file),video=/\.(mp4|mov)$/i.test(file.name),params={[video?'video_url':'image_url']:mediaUrl};if(post.format==='Reels')Object.assign(params,{media_type:'REELS',share_to_feed:'true',caption});else if(post.format==='Stories')Object.assign(params,{media_type:'STORIES'});else Object.assign(params,{caption});creation=await make(params)}
  await sql(db,`UPDATE ig_publications SET container=?,status='PROCESSING',detail=NULL,updated=? WHERE owner=? AND p=? AND post=?`,creation,Date.now(),owner,p,post.id).run();
  const ready=await waitContainer(env,creation,token,post.format==='Reels'||/\.(mp4|mov)$/i.test(files[0].name)?15000:5000);if(ready.status_code==='PUBLISHED'){await sql(db,`UPDATE ig_publications SET status='PUBLISHED',detail=?,lease=0,updated=? WHERE owner=? AND p=? AND post=?`,String(ready.status||''),Date.now(),owner,p,post.id).run();return igJson({ok:true,message:'O container já estava publicado na Meta. Nenhuma duplicata foi criada.'})}
  const published=await publishContainer(env,connection.ig,creation,token),publishedId=String(published.id);post.status=5;post.igMedia=publishedId;post.publishedAt=new Date().toISOString();await sql(db,`UPDATE ig_publications SET status='PUBLISHED',published_id=?,detail=NULL,lease=0,updated=? WHERE owner=? AND p=? AND post=?`,publishedId,Date.now(),owner,p,post.id).run();const changed=await sql(db,'UPDATE accounts SET state=?,rev=rev+1 WHERE id=? AND rev=?',JSON.stringify(workspace),owner,a.rev).run();return igJson({ok:true,id:publishedId,message:changed.meta.changes?'Publicado no Instagram.':'Publicado no Instagram; recarregue o Pauta para atualizar o card.'})
 }catch(e){const status=e.containerStatus||'FAILED',detail=e.containerDetail||e.diagnostic||e.message||'Falha desconhecida';await sql(db,'UPDATE ig_publications SET status=?,detail=?,lease=0,updated=? WHERE owner=? AND p=? AND post=?',status,String(detail).slice(0,500),Date.now(),owner,p,post.id).run();return igJson({error:(e.code===190?'Reconecte a conta do Instagram.':e.code===10||e.code===200?'A conexão não possui permissão para publicar. Reconecte a conta após habilitar a permissão de publicação na Meta.':e.message||'A Meta recusou a publicação.')+(e.diagnostic?' '+e.diagnostic+'.':'')},400)}
}
if(path==='ig/remove'){const c=await sql(db,'UPDATE ig_connections SET lease=? WHERE owner=? AND p=? AND lease<? RETURNING *',Date.now()+120000,owner,p,Date.now()).first();if(!c)return igJson({error:'Conta indisponível ou sincronização em andamento.'},409);try{await meta(graph(env,c.ig+'/permissions'),{}, {...authHeader(await secret(env,c.secret,true)),method:'DELETE'})}catch(e){if(e.code!==190){await sql(db,'UPDATE ig_connections SET lease=0 WHERE owner=? AND p=?',owner,p).run();return igJson({error:'A Meta não confirmou a revogação. Remova o acesso em Apps e sites no Instagram e tente novamente.'},502)}}await db.batch(['ig_records','ig_logs','ig_oauth','ig_connections'].map(t=>sql(db,'DELETE FROM '+t+' WHERE owner=? AND p=?',owner,p)));return igJson({ok:true})}return igJson({error:'Rota inválida.'},404)}
async function syncIg(env,owner,p,mode){let db=env.DB,t=Date.now(),c=await sql(db,'UPDATE ig_connections SET lease=? WHERE owner=? AND p=? AND lease<? AND until_ts<=? RETURNING *',t+360000,owner,p,t,t).first();if(!c)return {message:'Aguarde o intervalo entre sincronizações.'};let message='Atualização concluída.',status='Conectado',retry=t+60000,partial=false;
const write=async(kind,k,v)=>sql(db,'INSERT INTO ig_records VALUES(?,?,?,?,?) ON CONFLICT(owner,p,kind,k) DO UPDATE SET value=excluded.value',owner,p,kind,k,JSON.stringify(v)).run();
try{let token=await secret(env,c.secret,true);const savedIdentity=JSON.parse(c.identity||'{}'),api=savedIdentity._api||'facebook';if(c.expires<t+10*dayMs){let v=await refreshToken(env,token,api);token=v.access_token;await sql(db,'UPDATE ig_connections SET secret=?,expires=? WHERE owner=? AND p=?',await secret(env,token),t+(v.expires_in||5184000)*1000,owner,p).run()}
const get=(s,params)=>meta(graph(env,s,api),params,authHeader(token)),take=async(s,params)=>{let r=await optional(()=>get(s,params));if(!r?.data?.length)partial=true;return r?.data||[]};
const collect=async(edge,after,limit)=>{const media=await get(c.ig+'/'+edge,{fields:'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',limit,after});for(let m of media.data||[]){const story=edge==='stories',reel=m.media_product_type==='REELS';const fields=['reach','views','shares','total_interactions',...(story?[]:['saved']),...(reel?['ig_reels_avg_watch_time']:[])];let list=await take(m.id+'/insights',{metric:fields.join(',')});if(!list.length){for(const metric of fields)list.push(...await take(m.id+'/insights',{metric}))}let prior=await sql(db,"SELECT value FROM ig_records WHERE owner=? AND p=? AND kind='media' AND k=?",owner,p,m.id).first(),v={...JSON.parse(prior?.value||'{}'),...m,format:story?'Stories':reel?'Reels':m.media_type==='CAROUSEL_ALBUM'?'Carrossel':m.media_type==='VIDEO'?'Vídeo':'Foto',collected:t};for(let i of list){let n=i.values?.[0]?.value??i.total_value?.value;if(typeof n==='number')v[i.name]=n}await write('media',m.id,v)}return media.paging?.next?media.paging?.cursors?.after:null};
let storyCursor=null;do{storyCursor=await collect('stories',storyCursor,20)}while(storyCursor);
if(mode==='full'||c.day!==iso(t)){const identity={...(await get(c.ig,{fields:'id,username,biography,profile_picture_url,followers_count,follows_count,media_count'})),_api:api};await sql(db,'UPDATE ig_connections SET identity=? WHERE owner=? AND p=?',JSON.stringify(identity),owner,p).run();await write('followers',iso(t),{followers:identity.followers_count});let until=Math.floor(Date.parse(iso(t))/1000),params={period:'day',metric_type:'total_value',since:until-86400,until};let nums={};for(let n of ['reach','views','profile_views','profile_links_taps','accounts_engaged','likes','comments','saves','shares','follows_and_unfollows']){let list=await take(c.ig+'/insights',{...params,metric:n,...(n==='follows_and_unfollows'?{breakdown:'follow_type'}:{})});let v=list[0]?.total_value;if(typeof v?.value==='number')nums[n]=v.value;if(n==='follows_and_unfollows')for(let r of v?.breakdowns?.[0]?.results||[])nums[String(r.dimension_values?.[0]).toLowerCase()]=r.value}
const dailyKey=iso(t-dayMs),priorDay=await sql(db,"SELECT value FROM ig_records WHERE owner=? AND p=? AND kind='daily' AND k=?",owner,p,dailyKey).first();await write('daily',dailyKey,{...JSON.parse(priorDay?.value||'{}'),...nums});
if(identity.followers_count>=100)for(let dim of ['city','country','age','gender']){let list=await take(c.ig+'/insights',{metric:'follower_demographics',period:'lifetime',metric_type:'total_value',timeframe:'this_month',breakdown:dim});let values=list[0]?.total_value?.breakdowns?.[0]?.results;if(values)await write('audience',iso(t)+'-'+dim,{date:iso(t),values})}
await sql(db,'UPDATE ig_connections SET day=? WHERE owner=? AND p=?',iso(t),owner,p).run()}
let after=c.cursor||undefined;let cursor=await collect('media',after,8);await sql(db,'UPDATE ig_connections SET cursor=? WHERE owner=? AND p=?',cursor||null,owner,p).run();if(partial)message='Atualizado com dados parciais. A Meta não retornou algumas métricas.';
}catch(e){status=e.code===190?'Token expirado':'Erro';message=e.message?.startsWith('A Meta')||e.code||e.limited?e.message:'Falha na sincronização. Tente novamente.';retry=t+(e.code===190?dayMs:e.delay||900000)}
await sql(db,'INSERT INTO ig_logs VALUES(?,?,?,?) ON CONFLICT(owner,p,ts) DO UPDATE SET msg=excluded.msg',owner,p,t,message).run();await sql(db,'UPDATE ig_connections SET status=?,until_ts=?,lease=0 WHERE owner=? AND p=?',status,retry,owner,p).run();return {message,status}}
export async function scheduledIg(env){await initIg(env.DB);const due=await rows(env.DB,'SELECT c.owner,c.p FROM ig_connections c JOIN accounts a ON a.id=c.owner WHERE c.until_ts<=? AND c.lease<? AND EXISTS(SELECT 1 FROM json_each(a.state,\'$.profiles\') i WHERE json_extract(i.value,\'$.id\')=c.p) ORDER BY c.until_ts LIMIT 3',Date.now(),Date.now());let out=[];for(let c of due)out.push((await syncIg(env,c.owner,c.p,'tick')).status);return {processed:out.length,results:out}}
