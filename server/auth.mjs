import {createHmac,timingSafeEqual,randomBytes,createHash} from 'node:crypto';
const b64=buf=>Buffer.from(buf).toString('base64url');
const sig=(value,key)=>createHmac('sha256',key).update(value).digest();
const safeEqual=(a,b)=>{try{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}catch{return false}};
export const safeReturn=v=>typeof v==='string'&&v.startsWith('/')&&!v.startsWith('//')&&!/[\\\r\n]/.test(v)?v:'/academy/';
export function sign(value,key){const body=b64(JSON.stringify(value));return body+'.'+b64(sig(body,key))}
export function verify(value,key){
 if(!key||typeof value!=='string'||value.length>4096)return null;
 const [body,s,extra]=value.split('.');if(extra||!body||!s||!safeEqual(sig(body,key),Buffer.from(s,'base64url')))return null;
 try{const val=JSON.parse(Buffer.from(body,'base64url').toString());return Number.isSafeInteger(val.exp)&&val.exp>Date.now()?val:null}catch{return null}
}
const cookies=req=>Object.fromEntries((req.headers.get('cookie')||'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(a=>a.length===2));
export const authReady=env=>!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&env.SESSION_SECRET&&env.SESSION_SECRET.length>=32&&env.PUBLIC_ORIGIN);
export function identity(req,env){
 const v=verify(cookies(req).academy_session,env.SESSION_SECRET);
 return v&&typeof v.sub==='string'&&typeof v.email==='string'&&v.sub.startsWith('google:')?v:null;
}
const cookie=(name,v,seconds,env)=>`${name}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${env.PUBLIC_ORIGIN.startsWith('https://')?'; Secure':''}`;
const redirect=(url,setCookies=[])=>{const h=new Headers({'location':url,'cache-control':'no-store'});for(const s of setCookies)h.append('set-cookie',s);return new Response(null,{status:303,headers:h})};
const error=(s,status)=>new Response(s,{status,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
export async function authRoute(req,env){
 const url=new URL(req.url);const path=url.pathname;
 if(!['/signin-with-chatgpt','/signout-with-chatgpt','/auth/google/callback'].includes(path))return null;
 if(req.method!=='GET')return error('Method not allowed',405);
 if(path==='/signout-with-chatgpt')return redirect(safeReturn(url.searchParams.get('return_to')),[cookie('academy_session','',0,env)]);
 if(!authReady(env))return error('Google sign-in has not been configured by the site owner.',503);
 const callback=env.PUBLIC_ORIGIN+'/auth/google/callback';
 if(path==='/signin-with-chatgpt'){
  const state=b64(randomBytes(32)),verifier=b64(randomBytes(48)),challenge=b64(createHash('sha256').update(verifier).digest());
  const value=sign({state,verifier,returnTo:safeReturn(url.searchParams.get('return_to')),exp:Date.now()+600000},env.SESSION_SECRET);
  const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');u.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email profile',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}).toString();
  return redirect(u.href,[cookie('academy_oauth',value,600,env)]);
 }
 const v=verify(cookies(req).academy_oauth,env.SESSION_SECRET);const code=url.searchParams.get('code'),state=url.searchParams.get('state');
 if(!v||!code||!state||!safeEqual(v.state,state))return error('Sign-in session expired or invalid. Try again.',400);
 try{
  const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:callback,grant_type:'authorization_code',code_verifier:v.verifier}),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!token.ok)return error('Google sign-in failed. Try again.',401);
  const t=await token.json();if(!t.access_token)return error('Google sign-in failed.',401);
  const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+t.access_token},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!info.ok)return error('Google profile verification failed.',401);
  const profile=await info.json();
  if(typeof profile.sub!=='string'||profile.sub.length>200||typeof profile.email!=='string'||profile.email.length>254||profile.email_verified!==true)return error('A verified Google account is required.',403);
  const value=sign({sub:'google:'+profile.sub,email:profile.email.toLowerCase(),name:String(profile.name||profile.email.split('@')[0]).slice(0,100),exp:Date.now()+7*86400000},env.SESSION_SECRET);
  return redirect(safeReturn(v.returnTo),[cookie('academy_oauth','',0,env),cookie('academy_session',value,604800,env)]);
 }catch{return error('Google sign-in is temporarily unavailable. Try again.',503)}
}
