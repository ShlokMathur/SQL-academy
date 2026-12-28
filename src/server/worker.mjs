import {subscriptionConfig,subscriptionEntitlement,subscriptionAction,subscriptionWebhook} from './subscriptions.mjs';
import {sanitizeState,stateMetrics} from './state.mjs';
import {IntegrationError,integrationsStatus,tutorCall,providerCreate,providerSync,providerCancel,providerRefund,providerWebhook,providerList,tutorAggregate,rangeAsset} from './integrations.mjs';

// The hosting gateway supplies authenticated identity and enforces the site's audience.
// Live billing deliberately cannot be enabled by this worker. Optional test provider is separately gated.
// Do not use client-submitted state as authoritative evidence for credentials or payment.
const MAX_BODY = 1_700_000;
const PLANS = Object.freeze([
  {id:'free',label:'Starter',amountMinor:0,currency:'INR',interval:'none',live:false},
  {id:'basic',label:'Basic monthly',amountMinor:9900,currency:'INR',interval:'month',live:false},
  {id:'pro',label:'Pro monthly',amountMinor:29900,currency:'INR',interval:'month',live:false},
]);
const SECURE={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin','x-robots-tag':'noindex'};
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{...SECURE,...headers}});
const fail=(error,status,headers)=>json({error},status,headers);
const HTTPError=class extends Error{constructor(status,message,retryAfter){super(message);this.status=status;this.retryAfter=retryAfter}};
const jsonObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x:null;
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const scalar=(n)=>Number(n||0);
const sourceName=v=>['direct','linkedin','youtube','google','referral','university','community','other'].includes(v)?v:'direct';
const knownPlans=['free','basic','pro','monthly','one-time'];
const categories=['bug','lesson','grading','video','idea','other'];
async function accountTag(u){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sql-academy-account-v1:'+u.id));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}

function getUser(req){
  let id=req.headers.get('oai-authenticated-user-id');
  if(!id || id.length>256)return null;
  let email=clean(req.headers.get('oai-authenticated-user-email'),254);
  let name=clean(req.headers.get('oai-authenticated-user-full-name'),100);
  if(req.headers.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8'){
    try{name=decodeURIComponent(name)}catch{name=''}
  }
  return {id,email:email.toLowerCase(),name:name||email.split('@')[0]||'Learner'};
}
function isAdmin(u,env){
  return !!u && !!u.email && !!env.ADMIN_EMAIL && u.email===String(env.ADMIN_EMAIL).trim().toLowerCase();
}
function isTest(u,env){
  return isAdmin(u,env) || (!!u.email && String(env.TEST_USER_EMAILS||'').split(',').some(e=>e.trim().toLowerCase()===u.email));
}
function entitlement(a,admin){
  return {plan:admin&&a?.trial_preview?'preview':'free',beta:true,premium:false,billingEnabled:false,isAdmin:admin,priceInterest:a?.price_interest||null};
}
function readState(account){
  if(!account?.state_json)return null;
  return sanitizeState(JSON.parse(account.state_json));
}
function dbRun(env,sql,...args){return env.DB.prepare(sql).bind(...args).run()}
function dbFirst(env,sql,...args){return env.DB.prepare(sql).bind(...args).first()}
function dbAll(env,sql,...args){return env.DB.prepare(sql).bind(...args).all()}
async function account(env,u,src){
  await dbRun(env,'INSERT INTO academy_accounts(user_id,is_test,source) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET is_test=excluded.is_test',u.id,isTest(u,env)?1:0,sourceName(src));
  return dbFirst(env,'SELECT * FROM academy_accounts WHERE user_id=?',u.id);
}
async function day(env,u){
  await dbRun(env,"INSERT OR IGNORE INTO academy_days(user_id,day) VALUES(?,date('now'))",u.id);
}
async function limit(env,u,action,max,seconds=60){
  const bucket=Math.floor(Date.now()/1000/seconds);
  // One bounded row per user/action, atomic count and bucket reset.
  const row=await dbFirst(env,`INSERT INTO academy_rate_limits(user_id,action,bucket,requests) VALUES(?,?,?,1)
    ON CONFLICT(user_id,action) DO UPDATE SET requests=CASE WHEN bucket=excluded.bucket THEN requests+1 ELSE 1 END,bucket=excluded.bucket
    RETURNING requests`,u.id,action,bucket);
  if(Number(row?.requests)>max)throw new HTTPError(429,'Too many requests. Try again later.',Math.max(1,(bucket+1)*seconds-Math.floor(Date.now()/1000)));
}
function writeAllowed(req){
  const url=new URL(req.url),origin=req.headers.get('origin');
  if((origin&&origin!==url.origin)||req.headers.get('sec-fetch-site')==='cross-site')throw new HTTPError(403,'Cross-origin request refused');
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw new HTTPError(415,'Use application/json');
}
async function body(req,max=MAX_BODY){
  writeAllowed(req);
  const declared=Number(req.headers.get('content-length')||0);
  if(declared>max)throw new HTTPError(413,'Request body exceeds limit');
  const reader=req.body?.getReader();
  if(!reader)throw new HTTPError(400,'JSON object required');
  let count=0,chunks=[];
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max){await reader.cancel();throw new HTTPError(413,'Request body exceeds limit')}chunks.push(value)}
  }finally{reader.releaseLock()}
  const bytes=new Uint8Array(count);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  let parsed;
  try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
  catch{throw new HTTPError(400,'Invalid JSON')}
  if(!jsonObject(parsed))throw new HTTPError(400,'JSON object required');
  return parsed;
}
async function adminSummary(env){
  // No names, email, query drafts, personal notes, or individual messages leave this endpoint.
  const memberCounts=await dbFirst(env,`SELECT COUNT(*) paid_users,COALESCE(SUM(CASE WHEN tier='basic' THEN 9900 ELSE 29900 END),0) monthly_value FROM academy_subscriptions s JOIN academy_accounts a ON a.user_id=s.user_id WHERE s.mode='live' AND s.paid_until>? AND a.is_test=0`,Math.floor(Date.now()/1000));
  const totals=await dbFirst(env,`SELECT COUNT(*) accounts,
    COALESCE(SUM(CASE WHEN first_query_at IS NOT NULL THEN 1 ELSE 0 END),0) first_query,
    COALESCE(SUM(CASE WHEN activated_at IS NOT NULL THEN 1 ELSE 0 END),0) activated,
    COALESCE(SUM(CASE WHEN lessons_studied>0 THEN 1 ELSE 0 END),0) began_learning,
    COALESCE(SUM(CASE WHEN units_passed>0 THEN 1 ELSE 0 END),0) completed_unit,
    COALESCE(SUM(practice_passes),0) practice_passes
    FROM academy_accounts WHERE is_test=0`);
  const days=await dbFirst(env,`SELECT
    COUNT(DISTINCT CASE WHEN d.day=date('now') THEN a.user_id END) daily,
    COUNT(DISTINCT CASE WHEN d.day>=date('now','-6 days') THEN a.user_id END) weekly,
    COUNT(DISTINCT CASE WHEN d.day>=date('now','-29 days') THEN a.user_id END) monthly
    FROM academy_days d JOIN academy_accounts a ON a.user_id=d.user_id WHERE a.is_test=0`);
  const retention=await dbFirst(env,`SELECT
    COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM academy_days d WHERE d.user_id=a.user_id AND d.day>date(a.created_at)) THEN 1 ELSE 0 END),0) returned_after_signup,
    COALESCE(SUM(CASE WHEN date(a.created_at)<=date('now','-7 days') THEN 1 ELSE 0 END),0) eligible_7d,
    COALESCE(SUM(CASE WHEN date(a.created_at)<=date('now','-7 days') AND EXISTS
      (SELECT 1 FROM academy_days d WHERE d.user_id=a.user_id AND d.day>date(a.created_at) AND d.day<=date(a.created_at,'+7 days')) THEN 1 ELSE 0 END),0) returned_7d
    FROM academy_accounts a WHERE a.is_test=0`);
  const funnel=await dbAll(env,`SELECT source,COUNT(*) accounts,SUM(first_query_at IS NOT NULL) firstQuery,SUM(activated_at IS NOT NULL) activated,SUM(units_passed>0) completedUnit FROM academy_accounts WHERE is_test=0 GROUP BY source`);
  const cohorts=await dbAll(env,`SELECT date(a.created_at) cohort,COUNT(*) accounts,SUM(date(a.created_at)<=date('now','-7 days')) eligible7Day,SUM(date(a.created_at)<=date('now','-7 days') AND EXISTS(SELECT 1 FROM academy_days d WHERE d.user_id=a.user_id AND d.day>date(a.created_at) AND d.day<=date(a.created_at,'+7 days'))) returning7Day FROM academy_accounts a WHERE a.is_test=0 AND date(a.created_at)>=date('now','-89 days') GROUP BY date(a.created_at) ORDER BY cohort DESC`);
  const interest=await dbAll(env,'SELECT price_interest choice,COUNT(*) count FROM academy_accounts WHERE is_test=0 AND price_interest IS NOT NULL GROUP BY price_interest');
  const sources=await dbAll(env,'SELECT source,COUNT(*) count FROM academy_accounts WHERE is_test=0 GROUP BY source');
  const feedback=await dbAll(env,`SELECT f.category,COUNT(*) count FROM academy_feedback f
    JOIN academy_accounts a ON a.user_id=f.user_id WHERE a.is_test=0 GROUP BY f.category`);
  const trend=await dbAll(env,`SELECT d.day,COUNT(*) count FROM academy_days d JOIN academy_accounts a ON a.user_id=d.user_id
    WHERE a.is_test=0 AND d.day>=date('now','-29 days') GROUP BY d.day ORDER BY d.day`);
  return {
    accounts:scalar(totals.accounts),firstQuery:scalar(totals.first_query),activated:scalar(totals.activated),beganLearning:scalar(totals.began_learning),
    completedUnit:scalar(totals.completed_unit),practicePasses:scalar(totals.practice_passes),
    dailyActive:scalar(days.daily),weeklyActive:scalar(days.weekly),monthlyActive:scalar(days.monthly),
    returning:scalar(retention.returned_after_signup),eligible7Day:scalar(retention.eligible_7d),returning7Day:scalar(retention.returned_7d),
    retention7Day:retention.eligible_7d?Math.round(1000*retention.returned_7d/retention.eligible_7d)/10:null,
    interest:interest.results||[],sources:sources.results||[],feedback:feedback.results||[],
    feedbackCount:(feedback.results||[]).reduce((a,r)=>a+scalar(r.count),0),activeTrend:trend.results||[],sourceFunnel:funnel.results||[],cohortRetention:cohorts.results||[],aiUsage:await tutorAggregate(env),
    paidUsers:scalar(memberCounts.paid_users),activeMonthlyPlanValueMinor:scalar(memberCounts.monthly_value),revenueMinor:subscriptionConfig(env)?.mode==='live'?null:0,billingEnabled:subscriptionConfig(env)?.mode==='live',anonymousVisitors:null,measuredAt:new Date().toISOString(),
    notes:'Signed-in accounts only; owner/configured test identities excluded. Study/activation metrics come from learner-submitted browser progress, not supervised verification. Payment totals require merchant settlement reconciliation; test accounts excluded.'
  };
}
async function handleApi(req,env,path,method){
  const u=getUser(req);if(!u)return fail('Sign in with ChatGPT to access account features.',401);
  const admin=isAdmin(u,env);
  // The provider webhook uses HMAC, not learner auth; authenticated callers without test mode still see 503.
  if(!env.DB)return fail('Cloud database is not configured.',503);
  if(path.startsWith('/api/subscriptions/')){
    const action=path.split('/').pop();
    if(!['status','create','verify','refresh','cancel'].includes(action)||(action==='status'?method!=='GET':method!=='POST'))return fail('Unknown subscription action',404);
    await limit(env,u,'subscription-'+action,action==='create'?6:20,action==='create'?3600:60);
    await account(env,u);
    const raw=method==='POST'?await body(req,2048):{};
    return json(await subscriptionAction(env,u,admin,action,raw));
  }
  if(path==='/api/integrations'&&method==='GET'){await limit(env,u,'integrations',30);return json(integrationsStatus(env,admin));}
  if(path==='/api/tutor'&&method==='POST'){const raw=await body(req,14000);await limit(env,u,'tutor',8);return json(await tutorCall(env,u,admin,raw));}
  if(path==='/api/billing/history'&&method==='GET'){await limit(env,u,'provider-history',30);return json(await providerList(env,u,admin));}
  if(path==='/api/billing/create'&&method==='POST'&&integrationsStatus(env,admin).billing.configured){const raw=await body(req,2048);await limit(env,u,'provider-create',8,3600);await account(env,u);return json(await providerCreate(env,u,admin,raw));}
  if(path==='/api/billing/sync'&&method==='POST'&&integrationsStatus(env,admin).billing.configured){const raw=await body(req,2048);await limit(env,u,'provider-sync',10);return json(await providerSync(env,u,admin,raw));}
  if(path==='/api/billing/cancel'&&method==='POST'&&integrationsStatus(env,admin).billing.configured){const raw=await body(req,1024);await limit(env,u,'provider-cancel',5);return json(await providerCancel(env,u,admin,raw));}
  if(path==='/api/billing/refund'&&method==='POST'&&integrationsStatus(env,admin).billing.configured){const raw=await body(req,1024);await limit(env,u,'provider-refund',5);return json(await providerRefund(env,u,admin,raw));}
  if(path==='/api/me'&&method==='GET'){
    await limit(env,u,'read',120);
    let a=await account(env,u,new URL(req.url).searchParams.get('source'));await day(env,u);
    const tag=await accountTag(u);const member=await subscriptionEntitlement(env,u,admin);
    return json({user:{name:u.name,id:tag},accountId:tag,state:readState(a),revision:a.revision,entitlement:{...entitlement(a,admin),plan:member.tier,premium:member.tier!=='free',billingEnabled:member.mode==='live'&&member.checkoutReady,membership:member},plans:PLANS,integrations:integrationsStatus(env,admin)});
  }
  if(path==='/api/state'&&method==='PUT'){
    const raw=await body(req);
    await limit(env,u,'state',40);
    if(!Number.isSafeInteger(raw.revision)||raw.revision<0)return fail('A valid revision is required',400);
    let state;try{state=sanitizeState(raw.state)}catch{return fail('Invalid progress format',400)}
    const data=JSON.stringify(state);if(new TextEncoder().encode(data).byteLength>MAX_BODY)return fail('Progress is too large to sync. Export it before trimming old drafts.',413);
    let a=await dbFirst(env,'SELECT * FROM academy_accounts WHERE user_id=?',u.id);
    if(!a&&raw.revision>0)return json({error:'The cloud account data was removed; sign in again',revision:0,state:null,accountDeleted:true},409);
    if(!a)a=await account(env,u);
    if(a.revision!==raw.revision)return json({error:'Progress changed on another device',revision:a.revision,state:readState(a)},409);
    let m=stateMetrics(state);
    let res=await dbRun(env,`UPDATE academy_accounts SET state_json=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP,
      first_query_at=CASE WHEN ?=1 THEN COALESCE(first_query_at,CURRENT_TIMESTAMP) ELSE first_query_at END,
      activated_at=CASE WHEN ?=1 THEN COALESCE(activated_at,CURRENT_TIMESTAMP) ELSE activated_at END,
      practice_passes=?,lessons_studied=?,units_passed=?
      WHERE user_id=? AND revision=?`,data,m.firstQuery?1:0,m.activated?1:0,m.practicePasses,m.lessonsStudied,m.unitsPassed,u.id,raw.revision);
    if(!res.meta?.changes){a=await dbFirst(env,'SELECT * FROM academy_accounts WHERE user_id=?',u.id);return json({error:'Progress changed on another device',revision:a?.revision??0,state:readState(a)},409)}
    await day(env,u);
    return json({ok:true,revision:raw.revision+1,state});
  }
  if(path==='/api/privacy/export'&&method==='GET'){
    await limit(env,u,'export',6);
    let a=await dbFirst(env,'SELECT * FROM academy_accounts WHERE user_id=?',u.id);
    let feedback=await dbAll(env,'SELECT category,lesson_id,message,created_at FROM academy_feedback WHERE user_id=? ORDER BY created_at',u.id);
    let activeDays=await dbAll(env,'SELECT day FROM academy_days WHERE user_id=? ORDER BY day',u.id);
    let checkout=await dbFirst(env,'SELECT quote_id,choice,amount_minor,created_at FROM academy_test_checkout WHERE user_id=?',u.id);
    const checkouts=await dbAll(env,'SELECT local_id,choice,amount_minor,currency,provider_id,payment_id,status,valid_until,created_at,updated_at FROM academy_provider_checkouts WHERE user_id=?',u.id);
    const subscriptions=await dbAll(env,'SELECT mode,tier,status,paid_until,cancel_scheduled FROM academy_subscriptions WHERE user_id=?',u.id);
    const aiUsage=await dbAll(env,'SELECT bucket,requests,input_tokens,output_tokens FROM academy_tutor_usage WHERE scope=? ORDER BY bucket','user:'+u.id);
    return json({subscriptions:subscriptions.results||[],providerTestCheckouts:checkouts.results||[],aiUsage:aiUsage.results||[],exportedAt:new Date().toISOString(),user:{name:u.name},state:readState(a),revision:a?.revision||0,joinedAt:a?.created_at||null,updatedAt:a?.updated_at||null,priceInterest:a?.price_interest||null,feedback:feedback.results||[],activeDays:(activeDays.results||[]).map(q=>q.day),testCheckout:checkout||null},200,{'content-disposition':'attachment; filename="sql-academy-data.json"'});
  }
  if(path==='/api/privacy/delete'&&method==='DELETE'){
    const raw=await body(req,512);if(raw.confirm!==true)return fail('Explicit confirmation required',400);
    await limit(env,u,'delete',3);
    const activeSub=await dbFirst(env,"SELECT 1 AS active FROM academy_subscriptions WHERE user_id=? AND (status NOT IN ('cancelled','completed','expired') OR paid_until>?)",u.id,Math.floor(Date.now()/1000));
    if(activeSub)return fail('Cancel the subscription and wait for the paid period to end before deleting the account.',409);
    // Batch is transactional; explicit deletes make erasure robust to future FK changes.
    await env.DB.batch([
      'DELETE FROM academy_feedback WHERE user_id=?','DELETE FROM academy_days WHERE user_id=?',
      'DELETE FROM academy_test_checkout WHERE user_id=?','DELETE FROM academy_provider_events WHERE local_id IN (SELECT local_id FROM academy_provider_checkouts WHERE user_id=?)','DELETE FROM academy_provider_checkouts WHERE user_id=?','DELETE FROM academy_subscriptions WHERE user_id=?','DELETE FROM academy_accounts WHERE user_id=?',
      'DELETE FROM academy_rate_limits WHERE user_id=?'
    ].map(sql=>env.DB.prepare(sql).bind(u.id)).concat(env.DB.prepare('DELETE FROM academy_tutor_usage WHERE scope=?').bind('user:'+u.id)));
    return json({ok:true,localDataNotDeleted:true,externalProviderDataNotDeleted:true,message:'Your saved academy cloud data was deleted. Clear your local browser progress separately if desired. This does not cancel test subscriptions or delete data held by external providers; reconcile them in the sandbox provider dashboard.'});
  }
  if(path==='/api/billing/interest'&&method==='POST'){
    const raw=await body(req,512);if(!knownPlans.includes(raw.choice))return fail('Unknown plan',400);
    await limit(env,u,'interest',8);await account(env,u);
    await dbRun(env,'UPDATE academy_accounts SET price_interest=?,price_interest_at=CURRENT_TIMESTAMP WHERE user_id=?',raw.choice,u.id);
    return json({ok:true,choice:raw.choice,billingEnabled:false,message:'Interest saved. No payment or subscription was created.'});
  }
  if(path==='/api/billing/preview'&&method==='POST'){
    if(!admin)return fail('Owner access required',403);
    const raw=await body(req,512);if(typeof raw.enabled!=='boolean')return fail('Provide enabled as true or false',400);
    await limit(env,u,'preview',10);await account(env,u);
    await dbRun(env,'UPDATE academy_accounts SET trial_preview=? WHERE user_id=?',raw.enabled?1:0,u.id);
    const a=await dbFirst(env,'SELECT * FROM academy_accounts WHERE user_id=?',u.id);
    return json({ok:true,entitlement:entitlement(a,true)});
  }
  if(path==='/api/billing/test-checkout'&&method==='POST'){
    if(!admin)return fail('Owner access required',403);
    const raw=await body(req,512),plan=[...PLANS,{id:'monthly',amountMinor:9900},{id:'one-time',amountMinor:29900}].find(p=>p.id===raw.choice&&p.id!=='free');
    if(!plan)return fail('Choose a supported test plan',400);
    await limit(env,u,'test-checkout',6);await account(env,u);
    const quoteId='test-'+crypto.randomUUID();
    await dbRun(env,`INSERT INTO academy_test_checkout(user_id,quote_id,choice,amount_minor) VALUES(?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET quote_id=excluded.quote_id,choice=excluded.choice,amount_minor=excluded.amount_minor,created_at=CURRENT_TIMESTAMP`,u.id,quoteId,plan.id,plan.amountMinor);
    return json({ok:true,test:true,quoteId,choice:plan.id,amountMinor:plan.amountMinor,currency:'INR',charged:false,entitlementChanged:false,billingEnabled:false,message:'Simulation only: no charge, card details, subscription, or premium entitlement.'});
  }
  if(path.startsWith('/api/billing/')&&['create','webhook','cancel','sync','refund'].includes(path.split('/').pop()))return fail('Live billing is disabled. No funds can be collected or transferred.',503);
  if(path==='/api/admin'&&method==='GET'){
    if(!admin)return fail('Owner access required',403);
    await limit(env,u,'admin',20);
    return json(await adminSummary(env));
  }
  if(path==='/api/feedback'&&method==='POST'){
    const raw=await body(req,8192),category=raw.category,lessonId=clean(raw.lessonId,40),message=typeof raw.message==='string'?raw.message.trim():'';
    if(!categories.includes(category)||message.length<5||message.length>2500||lessonId&&!/^\w[\w-]{0,39}$/.test(lessonId))return fail('Valid category, optional lesson ID, and 5–2500 character message required',400);
    await limit(env,u,'feedback',4,3600);await account(env,u);
    await dbRun(env,'INSERT INTO academy_feedback(id,user_id,category,lesson_id,message) VALUES(?,?,?,?,?)',crypto.randomUUID(),u.id,category,lessonId||null,message);
    return json({ok:true,message:'Feedback saved. Only aggregate categories are shown in analytics.'});
  }
  return fail('Endpoint not found or unsupported method',404);
}

const gatedScripts=new Set(['units-1.js','units-2.js','units-3.js','units-4.js','final.js','premium/curriculum.js','premium/learning-v7.js','premium/practice-bank.js','premium/cases.js','premium/sql-editor.js','premium/adaptive-v7.js']);

const assetMime={'.js':'application/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.mp4':'video/mp4','.vtt':'text/vtt; charset=utf-8','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.webp':'image/webp','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
async function decryptedAsset(req,env,path){
 // Standalone server stores premium assets outside the public document root.
 if(env.PROTECTED_ASSETS){const u=new URL(req.url);u.pathname=path==='/studio'?'/studio.html':path;return env.PROTECTED_ASSETS.fetch(new Request(u,req));}
 if(typeof env.ACADEMY_ASSET_KEY!=='string'||!/^([0-9a-f]{64})$/i.test(env.ACADEMY_ASSET_KEY))return fail('Protected content unavailable.',503);
 const lookup=path.endsWith('/')?path+'index.html':path==='/studio'?'/studio.html':path;
 const canonical=lookup.includes('.')?lookup:lookup+'/index.html';
 const aad=new TextEncoder().encode(canonical);
 const digest=await crypto.subtle.digest('SHA-256',aad);
 const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const u=new URL(req.url);u.pathname='/encrypted-content/'+hash+'.bin';u.search='';
 const encrypted=await env.ASSETS.fetch(new Request(u,{method:'GET'}));
 if(!encrypted.ok)return fail('Protected content not found.',404);
 const blob=await encrypted.arrayBuffer();if(blob.byteLength<28||blob.byteLength>8*1024*1024)return fail('Invalid protected content.',502);
 const sealed=new Uint8Array(blob);
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(env.ACADEMY_ASSET_KEY.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['decrypt']);
 const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.slice(0,12),additionalData:aad},key,sealed.slice(12)));
 const ext=canonical.slice(canonical.lastIndexOf('.')),type=assetMime[ext]||'application/octet-stream';
 const headers=new Headers({'content-type':type,'cache-control':'private, no-store','x-content-type-options':'nosniff','vary':'Cookie','accept-ranges':'bytes'});
 let start=0,end=plain.length-1,status=200;
 const range=req.headers.get('range');
 if(range&&req.method==='GET'){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  const invalid=()=>new Response(null,{status:416,headers:{'content-range':'bytes */'+plain.length,'cache-control':'private, no-store'}});
  if(!m||(!m[1]&&!m[2]))return invalid();
  if(!m[1]){let n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return invalid();start=Math.max(0,plain.length-n)}
  else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),end):end;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=plain.length)return invalid()}
  headers.set('content-range','bytes '+start+'-'+end+'/'+plain.length);status=206;
 }
 headers.set('content-length',String(end-start+1));
 return new Response(req.method==='HEAD'?null:plain.slice(start,end+1),{status,headers});
}
async function membershipAsset(req,env,pathname){
  // Decode only once, reject ambiguous aliases and treat every returned gated response as private.
  let path;try{path=decodeURIComponent(pathname)}catch{return fail('Invalid path',400)}
  if(path.includes('%')||path.includes('\\')||path.includes('//')||path.split('/').some(x=>x==='.'||x==='..'))return fail('Invalid path',400);
  const rel=path.startsWith('/academy/')?path.slice(9):'';
  const isScript=gatedScripts.has(rel),video=/^\/academy\/media\/lessons\/(\d+)-/.exec(path),revision=/^\/academy\/premium\/revision\/unit-(\d+)-/.exec(path),topic=/^\/topics\/(\d+)-/.exec(path);
  const unit=Number((video||revision||topic)?.[1]||0);
  const legacy=/^\/(?:studio(?:\.html)?|interview(?:\/|$)|learn(?:\/|$)|review(?:\/|$)|questions\.js|engine\.js)/.test(path);
  const lockedPro=legacy||path.startsWith('/guides/analyst-interviews/')||path==='/guides/analyst-interviews';
  if(!isScript&&unit<=2&&!lockedPro)return rangeAsset(req,env);
  const user=getUser(req),member=await subscriptionEntitlement(env,user,isAdmin(user,env));
  if(unit>2&&member.tier==='free'||lockedPro&&member.tier!=='pro'){
    return new Response(req.method==='HEAD'?null:'Membership required. Visit /academy/#plans to unlock.',{status:402,headers:{'cache-control':'private, no-store','content-type':'text/plain; charset=utf-8','vary':'Cookie'}});
  }
  let target=req;
  if(path.startsWith('/encrypted-content/'))return fail('Not found.',404);
  if(isScript){
    const needPro=['final.js','premium/cases.js','premium/adaptive-v7.js'].includes(rel);
    if(member.tier==='free'||needPro&&member.tier!=='pro'){
      const url=new URL(req.url);url.pathname='/academy/free-data/'+rel;target=new Request(url,req);
    }else{return decryptedAsset(req,env,path)}
  }else{return decryptedAsset(req,env,path)}
  const res=await rangeAsset(target,env);
  const h=new Headers(res.headers);h.set('cache-control','private, no-store');h.set('vary','Cookie');h.delete('etag');h.delete('last-modified');
  return new Response(res.body,{status:res.status,headers:h});
}

export default {async fetch(req,env){
  const path=new URL(req.url).pathname,method=req.method;
  try{
    if(path==='/api/subscriptions/webhook'&&method==='POST')return json(await subscriptionWebhook(req,env));
    if(path==='/api/billing/webhook'&&method==='POST'&&integrationsStatus(env,true).billing.configured)return json(await providerWebhook(req,env));
    if(path.startsWith('/api/content/')){
      if(method!=='GET'&&method!=='HEAD')return fail('Method not allowed',405);
      const u=new URL(req.url);u.pathname=path.slice('/api/content'.length);return membershipAsset(new Request(u,req),env,u.pathname);
    }
    if(path.startsWith('/api/'))return await handleApi(req,env,path,method);
    if(method!=='GET'&&method!=='HEAD')return fail('Method not allowed',405,{allow:'GET, HEAD'});
    // Asset-only paths remain exactly as before; Files are served by Cloudflare's static
    // asset service, including video range requests. Never bundle videos into the Worker.
    if(env.ASSETS&&typeof env.ASSETS.fetch==='function')return await membershipAsset(req,env,path);
    return new Response('Static asset binding unavailable',{status:503,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
  }catch(e){
    if(e instanceof IntegrationError)return fail(e.message,e.status);
    if(e instanceof HTTPError)return fail(e.message,e.status,e.status===429?{'retry-after':String(e.retryAfter||60)}:undefined);
    console.error('SQL Academy API failure:',e.name); // no body, email, query or identifier in logs
    return fail('Unable to complete the request. Please retry.',500);
  }
}};
