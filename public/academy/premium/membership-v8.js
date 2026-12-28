/* SQL Academy memberships. Access is decided by the server, not this UI. */
function loadedTier(){return (window.PREMIUM_CASES||[]).length?'pro':window.ACADEMY_UNITS?.find(u=>u.id===3)?.locked?'free':'basic'}
function membershipLocked(main,id){
 const tier=loadedTier(),pro=['projects','interviews','final','benchmark'];
 if(tier!=='pro'&&pro.includes(main))return 'pro';
 if(tier==='free'){
  if(['tracks','coach'].includes(main))return 'basic';
  if(['lesson','unit','videos'].includes(main)&&Number(String(id||'1').split('-')[0])>2)return 'basic';
  if(main==='practice'&&Number(String(id||'').match(/(?:practice-)?(\d+)-/)?.[1])>2)return 'basic';
 }
 return null;
}
function membershipLockPage(tier){
 return heading('MEMBERSHIP REQUIRED','Continue your SQL journey','Units 1–2 are free. '+(tier==='pro'?'This advanced learning tool is included with Pro.':'Units 3–12 unlock with either paid membership.'))+'<section class="panel"><h2>'+ (tier==='pro'?'Pro · ₹299/month':'Basic · ₹99/month')+'</h2><p>Your learning progress remains saved even while a unit is locked.</p>'+link('Compare plans','#plans','primary')+link('Back to free lessons','#lesson/1-1')+'</section>';
}
function membershipStatus(){const m=PREM.cloud?.entitlement?.membership;return m||{tier:loadedTier(),checkoutReady:false,paidUntil:0};}
function memberPlansPage(){
 const m=membershipStatus(),sub=m.subscription,ready=m.checkoutReady;
 const cards=[{id:'free',name:'Free',price:'₹0',list:['Units 1–2 · 8 lessons','24 animated videos','40 practice-bank challenges','SQL playground and progress dashboard']},{id:'basic',name:'Basic',price:'₹99/month',list:['All 12 units · 48 lessons','144 animated videos','Full lesson practice and revision','Career tracks and adaptive learning']},{id:'pro',name:'Pro',price:'₹299/month',list:['Everything in Basic','7 business projects','8 timed assessments and interview mocks','Portfolio and completion tools']}];
 return heading('MEMBERSHIP','Choose the right SQL Academy plan','Start free. Both paid plans unlock Units 3–12 after payment verification.')+
 '<div class="cards">'+cards.map(p=>'<article class="card plan"><h2>'+p.name+'</h2><strong class="plan-price">'+p.price+'</strong><ul class="goals">'+p.list.map(i=>'<li>'+E(i)+'</li>').join('')+'</ul>'+
 (p.id===m.tier?'<span class="pill">Current plan</span>':p.id==='free'?link('Start lessons','#lesson/1-1'):!PREM.cloud?.user?'<a class="btn primary" target="_top" href="/signin-with-chatgpt?return_to=/academy/">Sign in to subscribe</a>':ready?button('Subscribe '+p.name,'subscribe:'+p.id,'primary'):'<button class="btn" disabled>Checkout not enabled yet</button>')+
 '</article>').join('')+'</div><section class="panel"><h2>Your subscription</h2><p>'+E(m.tier.toUpperCase())+(m.mode==='test'?' · TEST MODE (no real charges)':'')+'</p>'+
 (sub?'<p>Status: '+E(sub.status)+(sub.paidUntil?' · Access through '+E(new Date(sub.paidUntil*1000).toLocaleString()):'')+(sub.cancelScheduled?' · Auto-renewal cancellation requested':'')+'</p>'+button('Refresh payment status','subscription-refresh')+(!sub.cancelScheduled&&!['cancelled','completed','expired'].includes(sub.status)?button('Cancel renewal','subscription-cancel','danger'):''):'')+
 '<p>Paid plans renew monthly for up to 12 cycles. You can cancel future renewal; access lasts through the verified paid period. Payment handled by Razorpay. No card details are stored by SQL Academy.</p>'+
 (!ready?'<div class="notice">Merchant checkout is not activated. No payment will be collected until the Razorpay account and plans are configured.</div>':'')+
 '<div id="subscriptionStatus" role="status"></div><p><a href="/terms/">Terms</a> · <a href="/privacy/">Privacy</a> · <a href="/refunds/">Cancellation and refund information</a> · <a href="/support/">Support</a></p></section>';
}
async function loadCheckout(){
 if(window.Razorpay)return;
 await new Promise((resolve,reject)=>{let s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=resolve;s.onerror=()=>reject(Error('Razorpay checkout could not load.'));document.head.appendChild(s)});
}
let memberBusy=false;
async function memberAction(op,tier){
 if(loadedTier()!=='pro'&&(['portfolio','completion','mock-start','mock-restart','mock-finish'].includes(op))){say('Pro membership required.');location.hash='plans';return true;}
 if(!['subscribe','subscription-refresh','subscription-cancel'].includes(op))return false;
 if(memberBusy)return true; memberBusy=true;
 try{
  if(op==='subscribe'){
   const m=membershipStatus(),amount=tier==='basic'?'₹99':'₹299';
   if(!m.checkoutReady)throw Error('Payment gateway has not been configured.');
   if(!confirm((m.mode==='test'?'TEST only — no real money. ':'')+'Authorize '+amount+' every month for up to 12 cycles with Razorpay? Cancel future renewal any time.'))return true;
   await loadCheckout();
   const result=await api('/api/subscriptions/create','POST',{tier,confirmRecurring:true});
   const checkout=new Razorpay({...result.checkout,handler:async response=>{
    try{await api('/api/subscriptions/verify','POST',{subscriptionId:response.razorpay_subscription_id,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature});say('Payment checked. Refreshing access.');location.reload()}catch(e){say(e.message+' Check payment status before trying again.')}
   },modal:{ondismiss:()=>say('Checkout closed. No access change until payment is verified.')}});
   checkout.on('payment.failed',()=>say('Payment failed or pending. No premium access granted.'));
   checkout.open();
  }else{
   if(op==='subscription-cancel'&&!confirm('Cancel future monthly renewal? You keep any verified paid period.'))return true;
   await api('/api/subscriptions/'+(op==='subscription-cancel'?'cancel':'refresh'),'POST',op==='subscription-cancel'?{confirmCancel:true}:{});
   location.reload();
  }
 }catch(e){say(e.message)}finally{memberBusy=false}
 return true;
}
setInterval(async()=>{if(!PREM.cloud?.user)return;try{const a=await api('/api/subscriptions/status');if(a.entitlement.tier!==loadedTier())location.reload();else PREM.cloud.entitlement.membership=a.entitlement}catch{}},60000);
