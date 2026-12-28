import http from 'node:http';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {openDatabase} from './db.mjs';
import {assetBinding} from './assets.mjs';
import {authRoute,identity,authReady} from './auth.mjs';
import worker from '../src/server/worker.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.PORT||8080);
const env={...process.env};
env.PUBLIC_ORIGIN=(env.PUBLIC_ORIGIN||'http://localhost:'+port).replace(/\/$/,'');
const origin=new URL(env.PUBLIC_ORIGIN);
if(origin.pathname!=='/'||origin.search||origin.hash||!['http:','https:'].includes(origin.protocol))throw Error('PUBLIC_ORIGIN must contain only the scheme and hostname');
if(env.NODE_ENV==='production'&&origin.protocol!=='https:'&&env.ALLOW_HTTP_PREVIEW!=='yes')throw Error('Production requires HTTPS, or explicit ALLOW_HTTP_PREVIEW=yes for pre-domain preview.');
if(env.RAZORPAY_SUBSCRIPTIONS_MODE==='live'&&(!authReady(env)||origin.protocol!=='https:'))throw Error('Live billing requires configured Google login and HTTPS.');
env.DB=openDatabase(resolve(env.DATABASE_PATH||root+'/data/academy.sqlite'),root+'/drizzle');
env.ASSETS=assetBinding(root+'/public');
env.PROTECTED_ASSETS=assetBinding(root+'/protected',{privateAsset:true});
const limit=2_000_000;
const server=http.createServer(async(req,res)=>{
 try{
  if(!req.url||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return}
  const url=new URL(req.url,origin);
  if(url.origin!==origin.origin){res.writeHead(400);res.end();return}
  const h=new Headers();
  for(const [k,value] of Object.entries(req.headers))if(value!==undefined&&!k.startsWith('oai-authenticated-user-')&&k!=='oai-sites-authorization'&&k!=='connection'&&k!=='transfer-encoding'&&k!=='host')h.set(k,Array.isArray(value)?value.join(', '):String(value));
  const method=req.method||'GET';
  let body;
  if(!['GET','HEAD'].includes(method)){
    if(Number(h.get('content-length')||0)>limit){res.writeHead(413);res.end();return}
    const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>limit){res.writeHead(413);res.end();return}chunks.push(chunk)}body=Buffer.concat(chunks);
  }
  let web=new Request(url,{method,headers:h,...(body?{body}:{})});
  const user=identity(web,env);
  if(user){h.set('oai-authenticated-user-id',user.sub);h.set('oai-authenticated-user-email',user.email);h.set('oai-authenticated-user-full-name',encodeURIComponent(user.name||'Learner'));h.set('oai-authenticated-user-full-name-encoding','percent-encoded-utf-8');web=new Request(url,{method,headers:h,...(body?{body}:{})})}
  let result;
  if(url.pathname==='/healthz')result=new Response(JSON.stringify({ok:env.DB.check()}),{headers:{'content-type':'application/json','cache-control':'no-store'}});
  else result=await authRoute(web,env)||await worker.fetch(web,env);
  // Prevent framing of checkout and learning app; Razorpay iframe itself remains allowed.
  const headers=Object.fromEntries(result.headers);delete headers['set-cookie'];
  const setCookies=result.headers.getSetCookie();if(setCookies.length)headers['set-cookie']=setCookies;
  headers['x-content-type-options']='nosniff';headers['referrer-policy']='strict-origin-when-cross-origin';headers['x-frame-options']='SAMEORIGIN';
  if(origin.protocol==='https:')headers['strict-transport-security']='max-age=31536000';
  res.writeHead(result.status,headers);
  if(!result.body||method==='HEAD'){res.end();return}
  const stream=Readable.fromWeb(result.body);res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
 }catch(e){if(!res.headersSent)res.writeHead(500,{'content-type':'text/plain','cache-control':'no-store'});res.end('Temporarily unavailable');console.error('Request error:',e.name)}
});
server.requestTimeout=30000;server.headersTimeout=10000;
server.listen(port,'0.0.0.0',()=>console.log('SQL Academy listening on port '+port));
process.on('SIGTERM',()=>server.close(()=>{env.DB.close();process.exit(0)}));
