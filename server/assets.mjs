import {stat,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {Readable} from 'node:stream';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.vtt':'text/vtt; charset=utf-8','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.wasm':'application/wasm','.zip':'application/zip','.woff2':'font/woff2'};
const fail=(code)=>new Response(null,{status:code,headers:{'cache-control':'no-store'}});
export function assetBinding(directory,{privateAsset=false}={}){
 const root=resolve(directory);
 return {async fetch(req){
  if(!['GET','HEAD'].includes(req.method))return fail(405);
  let p;try{p=decodeURIComponent(new URL(req.url).pathname)}catch{return fail(400)}
  if(p.includes('%')||p.includes('\\')||p.includes('\0')||p.split('/').some(x=>x==='..'||x==='.'||x.startsWith('.')&&x.length>0))return fail(400);
  let path=resolve(root,'.'+p);
  if(path!==root&&!path.startsWith(root+sep))return fail(404);
  let st;
  try{st=await stat(path);if(st.isDirectory()){path=resolve(path,'index.html');st=await stat(path)}if(!st.isFile()||!(await realpath(path)).startsWith(root+sep))return fail(404)}catch{return fail(404)}
  const h=new Headers({'content-type':types[extname(path)]||'application/octet-stream','x-content-type-options':'nosniff','accept-ranges':'bytes','cache-control':privateAsset?'private, no-store':'public, max-age=300'});
  let start=0,end=st.size-1,status=200;
  const range=req.headers.get('range');
  if(range&&req.method==='GET'&&st.size){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    const bad=()=>new Response(null,{status:416,headers:{'content-range':'bytes */'+st.size,'cache-control':'no-store'}});
    if(!m||(!m[1]&&!m[2]))return bad();
    if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return bad();start=Math.max(0,st.size-n)}
    else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),end):end;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=st.size)return bad()}
    h.set('content-range',`bytes ${start}-${end}/${st.size}`);status=206;
  }
  h.set('content-length',String(st.size?end-start+1:0));
  return new Response(req.method==='HEAD'||!st.size?null:Readable.toWeb(createReadStream(path,{start,end})),{status,headers:h});
 }};
}
