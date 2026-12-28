import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,readdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:net';
import {sign,verify,safeReturn} from '../server/auth.mjs';
const secret='test-only-session-secret-with-more-than-32-characters';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const freePort=()=>new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
test('Auth rejects tampering, expired cookies and unsafe redirects',()=>{
 const token=sign({sub:'google:test',email:'user@example.test',exp:Date.now()+60000},secret);
 assert.equal(verify(token,secret).sub,'google:test');
 assert.equal(verify(token+'a',secret),null);
 assert.equal(verify(sign({exp:Date.now()-1},secret),secret),null);
 assert.equal(safeReturn('//evil.example'),'/academy/');
 assert.equal(safeReturn('/\\evil.example'),'/academy/');
 assert.equal(safeReturn('/academy/#plans'),'/academy/#plans');
});
test('Standalone HTTP application, database, tier gates and cross-account isolation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'academy-portable-'));const dbPath=join(dir,'app.sqlite');const port=await freePort();const base='http://localhost:'+port;
 const env={...process.env,NODE_ENV:'development',PORT:String(port),PUBLIC_ORIGIN:base,DATABASE_PATH:dbPath,SESSION_SECRET:secret,ADMIN_EMAIL:'owner@example.test',GOOGLE_CLIENT_ID:'fixture-not-real',GOOGLE_CLIENT_SECRET:'fixture-not-real',RAZORPAY_SUBSCRIPTIONS_MODE:'test',RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'test-secret',RAZORPAY_BASIC_PLAN_ID:'plan_basic',RAZORPAY_PRO_PLAN_ID:'plan_pro',RAZORPAY_WEBHOOK_SECRET:'test-webhook-secret',RAZORPAY_LIVE_APPROVED:'no'};
 let processChild=spawn(process.execPath,['server/index.mjs'],{env,stdio:['ignore','pipe','pipe']});let logs='';processChild.stdout.on('data',c=>logs+=c);processChild.stderr.on('data',c=>logs+=c);
 const user=(sub,email)=>'academy_session='+sign({sub:'google:'+sub,email,name:'Fixture',exp:Date.now()+60000},secret);
 const owner=user('owner','owner@example.test'),guest=user('other','other@example.test');
 const req=(path,opts={})=>fetch(base+path,{redirect:'manual',...opts});
 try{
  let started=false;for(let i=0;i<80;i++){try{if((await req('/healthz')).ok){started=true;break}}catch{}await pause(100)}
  assert.ok(started,logs);
  assert.equal((await req('/')).status,200);
  assert.equal((await req('/academy/')).status,200);
  assert.equal((await req('/api/me')).status,401);
  assert.equal((await req('/api/me',{headers:{'oai-authenticated-user-id':'google:owner','oai-authenticated-user-email':'owner@example.test'}})).status,401);
  const free=await req('/api/content/academy/units-1.js?v=9');assert.equal(free.status,200);assert.match(await free.text(),/"locked":true/);
  assert.equal((await req('/api/content/academy/media/lessons/3-1-example.vtt')).status,402);
  assert.equal((await req('/academy/media/lessons/3-1-example.vtt')).status,402);
  assert.equal((await req('/protected/academy/media/lessons/3-1-example.vtt')).status,404);
  assert.equal((await req('/encrypted-content/any.bin')).status,404);
  let range=await req('/academy/media/lessons/1-1-example.mp4',{headers:{range:'bytes=0-99'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,100);
  assert.equal((await req('/api/subscriptions/status')).status,401);
  const oauth=await req('/signin-with-chatgpt?return_to=/academy/');assert.equal(oauth.status,303);const redirect=new URL(oauth.headers.get('location'));assert.equal(redirect.hostname,'accounts.google.com');assert.ok(redirect.searchParams.get('state'));assert.equal(redirect.searchParams.get('code_challenge_method'),'S256');
  assert.equal((await req('/auth/google/callback?code=fake&state=fake')).status,400);
  const own=await req('/api/me',{headers:{cookie:owner}});assert.equal(own.status,200);const other=await req('/api/me',{headers:{cookie:guest}});assert.equal(other.status,200);
  const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON');
  db.prepare("INSERT INTO academy_subscriptions(user_id,mode,tier,plan_id,provider_id,status,paid_until) VALUES(?,?,?,?,?,?,?)").run('google:owner','test','basic','plan_basic','sub_test','active',Math.floor(Date.now()/1000)+86400);
  db.close();
  assert.equal((await req('/api/content/academy/media/lessons/3-1-example.vtt',{headers:{cookie:owner}})).status,200);
  range=await req('/api/content/academy/media/lessons/3-1-example.mp4',{headers:{cookie:owner,range:'bytes=0-99'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,100);assert.equal(range.headers.get('cache-control'),'private, no-store');
  assert.equal((await req('/api/content/academy/media/lessons/3-1-example.vtt',{headers:{cookie:guest}})).status,402);
  const project=await req('/api/content/academy/premium/cases.js?v=9',{headers:{cookie:owner}});assert.equal(project.status,200);assert.match(await project.text(),/Pro membership required/);
  assert.equal((await req('/api/content/studio.html',{headers:{cookie:owner}})).status,402);
  const db2=new DatabaseSync(dbPath);db2.prepare("UPDATE academy_subscriptions SET tier='pro',plan_id='plan_pro' WHERE user_id='google:owner'").run();db2.close();
  assert.equal((await req('/api/content/studio.html',{headers:{cookie:owner}})).status,200);
  const pro=await req('/api/content/academy/premium/cases.js',{headers:{cookie:owner}});assert.match(await pro.text(),/Original SQL Academy premium case studies/);
  assert.equal((await req('/api/state',{method:'PUT',headers:{cookie:owner,origin:'https://evil.example','content-type':'application/json'},body:'{}'})).status,403);
  assert.equal((await req('/api/admin',{headers:{cookie:guest}})).status,403);
  assert.equal((await req('/api/admin',{headers:{cookie:owner}})).status,200);
  const db3=new DatabaseSync(dbPath);db3.prepare("UPDATE academy_subscriptions SET paid_until=0 WHERE user_id='google:owner'").run();db3.close();
  assert.equal((await req('/api/content/academy/media/lessons/3-1-example.vtt',{headers:{cookie:owner}})).status,402);
  processChild.kill('SIGTERM');await new Promise(r=>processChild.once('exit',r));
  processChild=spawn(process.execPath,['server/index.mjs'],{env,stdio:'ignore'});for(let i=0;i<80;i++){try{if((await req('/healthz')).ok)break}catch{}await pause(100)}
  assert.equal((await req('/api/me',{headers:{cookie:owner}})).status,200);
 }finally{processChild.kill('SIGTERM');await new Promise(r=>{if(processChild.exitCode!==null)r();else processChild.once('exit',r)});rmSync(dir,{recursive:true,force:true})}
});
