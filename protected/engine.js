importScripts('sql-asm.js')
let ready=initSqlJs().then(SQL=>{
let db=new SQL.Database()
db.run(`create table users(user_id integer primary key, signup_date text, gender text, age int, city text, platform text);
create table swipes(swipe_id integer primary key,sender_id int,receiver_id int,action text,swipe_date text);
create table matches(match_id integer primary key,user1_id int,user2_id int,match_date text);
create table user_activity(activity_id integer primary key,user_id int,activity_date text,event_name text);
create table subscriptions(subscription_id integer primary key,user_id int,plan_type text,amount int,payment_date text,status text);
begin`)
let seed=41,r=n=>(seed=seed*16807%2147483647)%n,day=d=>new Date(Date.UTC(2026,0,d)).toISOString().slice(0,10),dates=[0]
function insert(t,n){let s=db.prepare('insert into '+t+' values('+Array(n).fill('?').join(',')+')');return (...a)=>s.run(a)}
let u=insert('users',6),a=insert('user_activity',4),s=insert('swipes',5),m=insert('matches',4),p=insert('subscriptions',6)
for(let i=1;i<=1200;i++){
let d=1+r(38); dates.push(d)
u(i,day(d),r(100)<43?'Female':'Male',20+r(21),['Delhi','Mumbai','Bangalore','Pune','Chennai','Hyderabad','Kochi'][r(100)<5?6:r(6)],r(3)?'Android':'iOS')
a(null,i,day(d),'app_open')
for(let j=0;j<r(13);j++)a(null,i,day(d+r(15)),['app_open','profile_view','profile_view'][r(3)])
if(!r(4)){let k=r(3);p(null,i,['Monthly','Quarterly','Annual'][k],[499,999,2999][k],day(d+r(14)),r(5)?'Success':'Failed')}
}
let seen=new Set()
for(let j=0;j<7200;j++){
let i=1+r(1200),b=1+r(1200),key=[i,b].sort().join('-')
if(i===b||seen.has(key))continue
seen.add(key)
let d=Math.max(dates[i],dates[b])+r(8),like=r(10)<6
s(null,i,b,like?'Like':'Pass',day(d))
if(like&&!r(4)){s(null,b,i,'Like',day(d+1));m(null,i,b,day(d+1));if(r(3))a(null,i,day(d+1+r(3)),'message_sent')}
}
db.run('commit; pragma query_only=on')
return db})
onmessage=async e=>{try{let db=await ready;let res=db.exec(e.data);postMessage(res.pop()||{columns:[],values:[]})}catch(err){postMessage({error:err.message})}}
