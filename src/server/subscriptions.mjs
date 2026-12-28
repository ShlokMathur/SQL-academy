import {IntegrationError,integReadRaw} from "./integrations.mjs";
// Recurring subscription integration. Never accept a browser-supplied amount, tier or expiry.
export const SUB_PLANS = Object.freeze({basic:{amount:9900,label:'Basic',secret:'RAZORPAY_BASIC_PLAN_ID'},pro:{amount:29900,label:'Pro',secret:'RAZORPAY_PRO_PLAN_ID'}});
const subEnc = new TextEncoder();
const subId = (value,prefix) => typeof value==='string' && new RegExp('^'+prefix+'_[A-Za-z0-9]+$').test(value);
export function subscriptionConfig(env){
 const mode=env.RAZORPAY_SUBSCRIPTIONS_MODE; const key=env.RAZORPAY_KEY_ID; const secret=env.RAZORPAY_KEY_SECRET;
 if(!['test','live'].includes(mode)||typeof key!=='string'||!key.startsWith('rzp_'+mode+'_')||!secret||!env.RAZORPAY_WEBHOOK_SECRET||!Object.values(SUB_PLANS).every(p=>subId(env[p.secret],'plan'))||env.RAZORPAY_BASIC_PLAN_ID===env.RAZORPAY_PRO_PLAN_ID)return null;
 if(mode==='live'&&env.RAZORPAY_LIVE_APPROVED!=='yes')return null;
 return {mode,key,secret};
}
export async function verifyHmac(secret,body,signature){
 if(typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature))return false;
 const key=await crypto.subtle.importKey('raw',subEnc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),typeof body==='string'?subEnc.encode(body):body);
}
export async function subscriptionProvider(c,path,body){
 if(!/^\/(plans|subscriptions|payments|invoices)(?:\/[A-Za-z0-9_]+)*(?:\?[a-zA-Z0-9_=&]+)?$/.test(path))throw Error('Invalid provider path');
 const res=await fetch('https://api.razorpay.com/v1'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Basic '+btoa(c.key+':'+c.secret),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Razorpay request failed');return res.json();
}
export async function validatePlan(env,c,tier){
 const p=SUB_PLANS[tier];if(!p)throw Error('Unknown plan');const plan=await subscriptionProvider(c,'/plans/'+env[p.secret]);
 if(plan.id!==env[p.secret]||plan.period!=='monthly'||plan.interval!==1||plan.item?.currency!=='INR'||plan.item?.amount!==p.amount)throw Error('Plan price or billing interval mismatch');return plan.id;
}
// Paid-through must come from a captured invoice for this exact subscription, not mandate authorisation.
export async function verifiedPeriod(c,sub,tier,expectedPlan){
 if(!subId(sub.id,'sub')||sub.plan_id!==expectedPlan||sub.quantity!==1||!SUB_PLANS[tier]||!['active','pending','halted','cancelled','completed'].includes(sub.status))return null;
 const data=await subscriptionProvider(c,'/invoices?subscription_id='+sub.id+'&count=20');
 const now=Math.floor(Date.now()/1000);let end=0,paymentId=null;
 for(const inv of data.items||[]){
  if(inv.subscription_id!==sub.id||inv.status!=='paid'||inv.currency!=='INR'||inv.amount_paid!==SUB_PLANS[tier].amount||inv.amount_due!==0||!subId(inv.payment_id,'pay')||!Number.isSafeInteger(inv.billing_end)||inv.billing_end<=now)continue;
  const pay=await subscriptionProvider(c,'/payments/'+inv.payment_id);
  if(pay.id!==inv.payment_id||pay.invoice_id!==inv.id||pay.status!=='captured'||pay.captured!==true||pay.currency!=='INR'||pay.amount!==SUB_PLANS[tier].amount||pay.amount_refunded!==0)continue;
  if(inv.billing_end>end){end=inv.billing_end;paymentId=pay.id;}
 }
 return end?{paidUntil:end,paymentId}:null;
}
const subNow=()=>Math.floor(Date.now()/1000);
const subRow=(env,user,mode)=>env.DB.prepare('SELECT * FROM academy_subscriptions WHERE user_id=? AND mode=?').bind(user,mode).first();
const subRun=(env,sql,...args)=>env.DB.prepare(sql).bind(...args).run();
const subPublic=r=>r?{tier:r.tier,status:r.status,paidUntil:r.paid_until,cancelScheduled:!!r.cancel_scheduled,mode:r.mode}:null;
export async function subscriptionEntitlement(env,u,admin){
 const c=subscriptionConfig(env);
 if(!u||!env.DB||!c)return {tier:'free',mode:null,checkoutReady:false,paidUntil:0};
 if(c.mode==='test'&&!admin)return {tier:'free',mode:'test',checkoutReady:false,paidUntil:0};
 const row=await subRow(env,u.id,c.mode);
 const paid=!!row&&row.paid_until>subNow()&&!['creating','refunded','uncertain'].includes(row.status);
 return {tier:paid?row.tier:'free',mode:c.mode,checkoutReady:true,paidUntil:paid?row.paid_until:0,subscription:subPublic(row)};
}
async function reconcileSubscription(env,c,row){
 const s=await subscriptionProvider(c,'/subscriptions/'+row.provider_id);
 if(s.id!==row.provider_id||s.plan_id!==row.plan_id||s.quantity!==1)throw Error('Subscription identity or plan mismatch');
 const paid=await verifiedPeriod(c,s,row.tier,row.plan_id);
 await subRun(env,'UPDATE academy_subscriptions SET status=?,paid_until=?,payment_id=?,cancel_scheduled=?,updated_at=? WHERE provider_id=? AND mode=?',s.status,paid?.paidUntil||0,paid?.paymentId||null,s.has_scheduled_changes&&s.change_scheduled_at==='cycle_end'?1:row.cancel_scheduled,subNow(),row.provider_id,c.mode);
 return subRow(env,row.user_id,c.mode);
}
export async function subscriptionAction(env,u,admin,action,raw){
 const c=subscriptionConfig(env);
 if(!c||c.mode==='test'&&!admin)throw new IntegrationError(503,'Subscription checkout is not configured for this account.');
 let row=await subRow(env,u.id,c.mode);
 if(action==='status')return {subscription:subPublic(row),entitlement:await subscriptionEntitlement(env,u,admin)};
 if(action==='create'){
  const tier=raw.tier;
  if(!Object.hasOwn(SUB_PLANS,tier)||raw.confirmRecurring!==true)throw new IntegrationError(400,'Choose a monthly plan and confirm recurring billing.');
  if(row){
   if(row.status==='created'&&row.tier===tier&&row.provider_id)return {checkout:{key:c.key,subscription_id:row.provider_id,name:'SQL Academy',description:SUB_PLANS[tier].label+' monthly'+(c.mode==='test'?' (TEST)':'')},mode:c.mode};
   if(row.paid_until>subNow()||!['cancelled','completed','expired'].includes(row.status))throw new IntegrationError(409,'An existing subscription or pending checkout must be resolved before starting another.');
  }
  const plan=await validatePlan(env,c,tier);
  // Reserve the user/mode before contacting Razorpay; uncertain requests must be reconciled by an owner, not repeated.
  const reserve=await subRun(env,"INSERT INTO academy_subscriptions(user_id,mode,tier,plan_id,status,updated_at) VALUES(?,?,?,?,'creating',?) ON CONFLICT(user_id,mode) DO UPDATE SET tier=excluded.tier,plan_id=excluded.plan_id,provider_id=NULL,payment_id=NULL,paid_until=0,cancel_scheduled=0,status='creating',updated_at=excluded.updated_at WHERE academy_subscriptions.status IN ('cancelled','completed','expired') AND academy_subscriptions.paid_until<=?",u.id,c.mode,tier,plan,subNow(),subNow());
  if(!reserve.meta?.changes)throw new IntegrationError(409,'Subscription is already being prepared.');
  let s;try{s=await subscriptionProvider(c,'/subscriptions',{plan_id:plan,total_count:12,quantity:1,customer_notify:c.mode==='live'?1:0});if(!subId(s.id,'sub')||s.plan_id!==plan||s.status!=='created')throw Error('Uncertain provider response');}catch(e){await subRun(env,"UPDATE academy_subscriptions SET status='uncertain' WHERE user_id=? AND mode=?",u.id,c.mode);throw new IntegrationError(502,'Checkout creation could not be confirmed. Contact support before trying again.');}
  await subRun(env,"UPDATE academy_subscriptions SET provider_id=?,status='created',updated_at=? WHERE user_id=? AND mode=? AND status='creating'",s.id,subNow(),u.id,c.mode);
  return {checkout:{key:c.key,subscription_id:s.id,name:'SQL Academy',description:SUB_PLANS[tier].label+' monthly'+(c.mode==='test'?' (TEST)':'')},mode:c.mode};
 }
 if(!row?.provider_id)throw new IntegrationError(404,'No subscription found.');
 if(action==='verify'){
  if(raw.subscriptionId!==row.provider_id||!subId(raw.paymentId,'pay')||!await verifyHmac(c.secret,raw.paymentId+'|'+row.provider_id,raw.signature))throw new IntegrationError(400,'Invalid payment signature.');
 }
 if(action==='cancel'){
  if(raw.confirmCancel!==true)throw new IntegrationError(400,'Confirm cancellation of auto-renewal.');
  if(!row.cancel_scheduled&&!['cancelled','completed','expired'].includes(row.status)){
   await subscriptionProvider(c,'/subscriptions/'+row.provider_id+'/cancel',{cancel_at_cycle_end:row.paid_until>subNow()?1:0});
   await subRun(env,'UPDATE academy_subscriptions SET cancel_scheduled=1 WHERE provider_id=?',row.provider_id);
   row=await subRow(env,u.id,c.mode);
  }
 }
 row=await reconcileSubscription(env,c,row);
 return {subscription:subPublic(row),entitlement:await subscriptionEntitlement(env,u,admin)};
}
export async function subscriptionWebhook(req,env){
 const c=subscriptionConfig(env);if(!c)throw new IntegrationError(503,'Webhook disabled.');
 const bytes=await integReadRaw(req,128000);
 if(!await verifyHmac(env.RAZORPAY_WEBHOOK_SECRET,bytes,req.headers.get('x-razorpay-signature')))throw new IntegrationError(401,'Invalid webhook signature.');
 const eventId=req.headers.get('x-razorpay-event-id');
 if(!eventId||eventId.length>150)throw new IntegrationError(400,'Missing event ID.');
 const evt=JSON.parse(new TextDecoder().decode(bytes));
 const sid=evt.payload?.subscription?.entity?.id;
 const pay=evt.payload?.payment?.entity?.id||evt.payload?.refund?.entity?.payment_id;
 let row;
 if(subId(sid,'sub'))row=await env.DB.prepare('SELECT * FROM academy_subscriptions WHERE provider_id=? AND mode=?').bind(sid,c.mode).first();
 else if(subId(pay,'pay'))row=await env.DB.prepare('SELECT * FROM academy_subscriptions WHERE payment_id=? AND mode=?').bind(pay,c.mode).first();
 if(!row)return {ok:true,ignored:true};
 if(await env.DB.prepare('SELECT event_id FROM academy_subscription_events WHERE event_id=?').bind(eventId).first())return {ok:true,duplicate:true};
 // Always fetch current provider records, so out-of-order webhook delivery cannot roll a paid period back.
 await reconcileSubscription(env,c,row);
 await subRun(env,'INSERT OR IGNORE INTO academy_subscription_events(event_id,received_at) VALUES(?,?)',eventId,subNow());
 return {ok:true};
}
