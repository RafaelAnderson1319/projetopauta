import {api,session} from './api.mjs';
import {publicPage} from './public-pages.mjs';
import {scheduledIg} from './instagram.mjs';
export async function route(req,env,asset){const u=new URL(req.url);
if(['/login','/privacidade','/exclusao-de-dados'].includes(u.pathname)&&req.method==='GET')return publicPage(u.pathname,u.pathname==='/login'&&u.searchParams.has('erro'),env.PAUTA_SIGNUP_OPEN==='1');
if(u.pathname==='/api/ig/job'&&req.method==='POST'){if(!env.INSTAGRAM_CRON_SECRET||req.headers.get('Authorization')!=='Bearer '+env.INSTAGRAM_CRON_SECRET)return new Response(null,{status:403});return Response.json(await scheduledIg(env))}
if(u.pathname.startsWith('/api/'))return api(req,env);
if(!await session(req,env.DB))return Response.redirect(u.origin+'/login',303);
return asset(u.pathname==='/'?'/index.html':u.pathname)}
