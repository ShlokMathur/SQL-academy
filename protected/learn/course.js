const $=id=>document.getElementById(id),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),key='aisle-course-v1',groups=['Database foundations','SQL & reliability','Analytics & metrics','Product decisions'],stages=[]
let data={attempt:{},best:{}},worker,clock
function warn(){$('alert').textContent='Storage unavailable. Progress is kept only for this session.'}
try{data=JSON.parse(localStorage.getItem(key))||data;let score=localStorage.getItem('aisle-course-final-score');if(score!==null)data.best[22]=Number(score)}catch{warn()}
function save(){try{localStorage.setItem(key,JSON.stringify(data))}catch{warn()}}
for(let u=0;u<4;u++){
let unit=[]
for(let m=5*u;m<Math.min(18,5*u+5);m++){
let ids=checks.map((q,i)=>i).filter(i=>checks[i].m===m)
stages.push({u,m,name:topics[m],ids:ids.slice(0,3)})
unit.push(...ids.slice(3))
}
stages.push({u,m:-1,name:'Unit test '+(u+1),ids:unit})
}
stages.push({u:4,m:-1,name:'Final assessment',ids:[]})
const done=i=>i in data.best,current=()=>{let x=stages.findIndex((_,i)=>!done(i));return x<0?23:x},goto=i=>location.hash=i===23?'home':'s'+i
function menu(i){
let n=current()
$('menu').innerHTML=`<div class=flex><b>Study plan</b><small>${n}/23 · ${Math.round(n*100/23)}%</small></div><div class=bar><div style="width:${n*100/23}%"></div></div>`+groups.map((g,u)=>`<details ${stages[i]?.u===u?'open':''}><summary>${u+1}. ${g}</summary>`+stages.map((s,j)=>s.u!==u?'':`<button class="link ${i===j?'active':''} ${s.m<0?'exam':''}" onclick="goto(${j})"><b>${done(j)?'✓':s.m<0?'◇':String(s.m+1).padStart(2,'0')}</b>${s.name}<span>${done(j)?data.best[j]+'/'+s.ids.length:j>n?'·':''}</span></button>`).join('')+'</details>').join('')+`<button class="link exam ${i===22?'active':''}" onclick="goto(22)">Final assessment <span>${done(22)?data.best[22]+'/36':'40 questions'}</span></button><small>Best scores · Saved in this browser</small>`
}
function home(){
let n=current(),points=Object.values(data.best).reduce((a,b)=>a+b,0),available=stages.slice(0,n).reduce((a,s,i)=>a+(i===22?36:s.ids.length),0)
return `<article class=hero><span class=k>Business analyst &nbsp; / &nbsp; Aisle IJP practice</span><h1>${!n?'From database basics to product decisions':n===23?'Course complete':'Continue your study plan'}</h1><p>${n===23?'Review your lowest scores or repeat an assessment.':n?stages[n].name+' · '+(stages[n].m<0?'Assessment':units[stages[n].m][0]):'Learn through Hinglish explanations, worked examples and SQL you can run. Take a short quiz after each lesson.'}</p><div class=flex><button class=primary onclick="goto(${n===23?22:n})">${n===0?'Start module 1':n===23?'Review final':'Continue'} →</button><small>${n}/23 steps complete</small></div></article>
<article><span class=k>Your course</span><div class=flex>${[['18','Lessons'],['4','Unit tests'],['1','Final'],[available?points+'/'+available:'—','Best points']].map(([v,l])=>'<div><b class=num>'+v+'</b><br><small>'+l+'</small></div>').join('')}</div>
<p class=note style="margin-top:24px">Study each lesson, submit its three questions, then continue. Each unit ends with a fresh test. Aim for 80% as a practice goal. Any submitted score unlocks the next step.</p>
${[...groups,'Final assessment'].map((g,u)=>{let rows=stages.filter(s=>s.u===u),first=stages.indexOf(rows[0]),count=rows.filter(s=>done(stages.indexOf(s))).length;return `<div class="flex line"><div><b>${g}</b><br><small>${u===4?'36 choices + 4 written cases':'Modules '+(u*5+1)+'–'+Math.min(18,u*5+5)+' · '+rows.at(-1).ids.length+' test questions'}</small></div><button onclick="goto(${first+Math.min(count,rows.length-1)})">${count===rows.length?'Review':first>n?'Preview':'Open'} →</button></div>`}).join('')}
<p><small>Independent practice material. The existing standalone mock and the course final share the same question bank, with separate attempts.</small></p></article>`
}
function lesson(i){
let s=stages[i],m=s.m,l=units[m],sql=/^(SELECT|WITH|EXPLAIN)/.test(l[6])
return `<article class=hero><span class=k>Unit ${s.u+1} &nbsp; / &nbsp; Module ${m+1} of 18</span><h1>${s.name}</h1><p>${l[1]}</p><small>Learn → Worked example → Interview drill → Quiz</small></article>
<article><span class=k>In plain language</span><h2>${l[0]}</h2>${l.slice(2,5).map((x,j)=>{let [title,p]=x.split('|');return '<h3><span class=step>'+(j+1)+'</span>'+title+'</h3><p>'+p+'</p>'}).join('')}</article>
<article><span class=k>Worked example</span><h2>${l[5].split('|')[0]}</h2><p>${l[5].split('|')[1]}</p>
${sql?`<textarea spellcheck=false aria-label="Try SQL" id=sql>${esc(l[6].replace(/ (FROM|LEFT JOIN|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT) /g,'\n$1 '))}</textarea><div class=flex><button class=primary onclick="runSQL()">▶ Run example</button><small>SQLite · Read-only · First 20 rows</small></div><div id=result aria-live=polite></div>`:'<p class=note>'+l[6]+'</p>'}</article>
<article><span class=k>Practise aloud</span><h2>${l[7].split('|')[0]}</h2><details><summary>Reveal sample answer</summary><p>${l[7].split('|')[1]}</p></details></article>`
}
function runSQL(){
worker?.terminate();clearTimeout(clock)
let out=$('result');out.textContent='Running…';worker=new Worker('../engine.js')
let stop=()=>{worker.terminate();clearTimeout(clock)}
clock=setTimeout(()=>{stop();out.textContent='Query took too long. Try a smaller result.'},15000)
worker.onerror=()=>{stop();out.textContent='Unable to start the SQL engine. Reload the page.'}
worker.onmessage=({data:r})=>{stop();if(r.error){out.textContent=r.error;return}
out.innerHTML='<table><tr>'+r.columns.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr>'+r.values.slice(0,20).map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'NULL')+'</td>').join('')+'</tr>').join('')+'</table>'+r.values.length+' rows'}
worker.postMessage($('sql').value)
}
function entry(i){
let s=stages[i],prev=current(),a=data.attempt[i],locked=i>prev
let start=locked?`<p>Submit ${stages[prev].name} first. You can read any lesson in advance.</p><button onclick="goto(${prev})">Continue current step →</button>`:i===22?`<p>Choose a timed 60-minute attempt or untimed practice. Review your answers and written cases at the end. Your full-test score is recorded separately from the standalone mock.</p><a class="btn primary" href="../interview/final.html">Open final assessment →</a>`:`<div class=flex><button class=primary onclick="begin(${i})">${a?.complete?'Review answers':a?'Resume test':'Start '+(s.m<0?'unit test':'quiz')} →</button>${done(i)?'<button onclick="begin('+i+',true)">Retry</button>':''}</div>`
return (s.m>=0?lesson(i):`<article class=hero><span class=k>${i===22?'All 18 modules':'Unit '+(s.u+1)+' · '+groups[s.u]}</span><h1>${s.name}</h1><p>${i===22?'36 scored questions and four written prompts.':s.ids.length+' fresh questions. Check what you remember across this unit.'}</p></article>`)+`<article><span class=k>${done(i)?'Best score '+data.best[i]+'/'+(i===22?36:s.ids.length):'Knowledge check'}</span><h2>${i===22?'Ready for the interview?':s.ids.length+' questions · Feedback after submission'}</h2>${s.m<0&&i!==22?stages.map((r,j)=>r.u===s.u&&r.m>=0?'<div class="flex line"><a href="#s'+j+'">'+r.name+'</a><small>'+(done(j)?data.best[j]+'/3':'To study')+'</small></div>':'').join('')+'<br>':''}${start}${done(i)&&i<22?'<p><a href="#s'+(i+1)+'">Next · '+stages[i+1].name+' →</a></p>':''}</article>`
}
function shuffle(a){let b=a.slice();for(let j=b.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[b[j],b[k]]=[b[k],b[j]]}return b}
function begin(i,retry=false){
if(i>current())return
if(!data.attempt[i]||retry)data.attempt[i]={answers:{},ids:shuffle(stages[i].ids),orders:stages[i].ids.map(()=>shuffle([0,1,2])),pos:0}
save();location.hash='q'+i
}
function choose(i,k){let a=data.attempt[i];a.answers[a.pos]=k;save();document.querySelectorAll('.options button').forEach(b=>{let on=Number(b.value)===k;b.classList.toggle('picked',on);b.setAttribute('aria-pressed',on)});$('forward').disabled=false}
function advance(i,d){
let a=data.attempt[i]
if(a.complete)return
if(d>0&&!(a.pos in a.answers))return
if(a.pos+d===a.ids.length){a.complete=true;a.score=a.ids.filter((_,j)=>a.answers[j]===0).length;data.best[i]=Math.max(data.best[i]||0,a.score)}
else a.pos+=d
save();paint()
}
function test(i){
let a=data.attempt[i],s=stages[i],n=a.ids.length,j=a.pos,q=checks[a.ids[j]]
if(a.complete)return `<article class=hero><span class=k>${s.name} · Review</span><h1>${a.score} / ${n} correct</h1><p>${a.score===n?'All correct.':n-a.score+' to revisit. Read the feedback below.'}</p><div class=flex><button class=primary onclick="goto(${i+1})">Next · ${stages[i+1].name} →</button><button onclick="begin(${i},true);paint()">Try again</button></div></article><article>${a.ids.map((id,k)=>{let x=checks[id],v=a.answers[k];return `<div class=row><a href="#s${stages.findIndex(t=>t.m===x.m)}">${topics[x.m]} ↗</a><h3>${x.q}</h3><p class="${v?'wrong':'good'}">${v?'Your choice':'✓ Correct'} · ${x.a[v]}</p>${v?'<b>Correct answer · '+x.a[0]+'</b>':''}<p>${x.why}</p></div>`}).join('')}<button class=primary onclick="goto(${i+1})">Continue →</button></article>`
return `<article><div class=flex><span class=k>${s.name}</span><a href="#s${i}">Save & exit</a></div><h2>Question ${j+1} of ${n}</h2><div class=bar><div style="width:${(j+1)*100/n}%"></div></div><h2>${q.q}</h2><div class=options>${a.orders[j].map((k,t)=>`<button value="${k}" aria-pressed="${a.answers[j]===k}" class="${a.answers[j]===k?'picked':''}" onclick="choose(${i},${k})">${'ABC'[t]} &nbsp; ${q.a[k]}</button>`).join('')}</div><div class=flex><button ${j?'':'disabled'} onclick="advance(${i},-1)">← Back</button><button id=forward class=primary ${j in a.answers?'':'disabled'} onclick="advance(${i},1)">${j+1===n?'Submit answers':'Next'} →</button></div></article>`
}
function paint(){
worker?.terminate();clearTimeout(clock)
let match=location.hash.match(/^#([sq])(\d+)$/),i=match?Number(match[2]):-1
if(!stages[i])i=-1
menu(i<0?Math.min(current(),22):i);$('menu').classList.remove('open')
$('screen').innerHTML=i<0?home():match[1]==='q'&&data.attempt[i]?test(i):entry(i)
window.scrollTo(0,0)
}
window.onhashchange=paint;window.onpageshow=e=>{if(e.persisted)location.reload()};paint()
