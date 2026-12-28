// Server accepts only independently bounded, named progress properties.
// This data is learner-submitted, not authoritative evidence for certificates or billing.
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = v => isObj(v) ? v : {};
const bad = new Set(['__proto__','constructor','prototype']);
const keyOK = k => typeof k==='string' && k.length>=1 && k.length<=180 && /^[a-zA-Z0-9_.\/:\-]+$/.test(k) && !k.split(/[./:]/).some(x=>bad.has(x));
const txt = (x,n) => typeof x==='string' ? x.slice(0,n) : '';
const int = (x,max,d=0,min=0) => typeof x==='number' && Number.isFinite(x) ? Math.min(max,Math.max(min,Math.floor(x))) : d;
const num = (x,max,d=0) => typeof x==='number' && Number.isFinite(x) ? Math.min(max,Math.max(0,x)) : d;
const bool = x => x===true;
const iso = (x, dayOnly = false) => {
  if(typeof x !=='string' || x.length>32 || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(x))return '';
  let d=new Date(x);if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==x.slice(0,10))return '';
  return dayOnly?x.slice(0,10):x;
};
const stamp = x => typeof x==='number' && Number.isFinite(x) && x>=0 && x<=4102444800000 ? x : iso(x);
const map = (v,limit,fn,keyFilter=keyOK) => {
  const result=Object.create(null);
  let n=0;
  for(const [k,x] of Object.entries(obj(v))){
    if(n>=limit)break;if(!keyFilter(k))continue;
    const y=fn(x,k);if(y!==undefined){result[k]=y;n++}
  }
  return result;
};
const selections=v=>map(v,250,x=>Number.isInteger(x)&&x>=0&&x<=12?x:typeof x==='string'?txt(x,1000):x===true||x===false?x:undefined);
const boolmap=(v,limit=3000)=>map(v,limit,x=>typeof x==='boolean'?bool(x):undefined);
const dateFields=x=>({due:stamp(x.due),level:int(x.level,20),wrong:int(x.wrong,100000),updated:stamp(x.updated)});
export function sanitizeState(input){
  if(!isObj(input)||input.version!==1)throw new Error('Invalid progress format');
  const p=obj(input.profile);const prefs=obj(input.preferences);
  const diag=obj(input.diagnostic);
  return {
    version:1,
    profile:{name:txt(p.name,50)||'Learner',pace:[12,16].includes(p.pace)?p.pace:16,goal:int(p.goal,240,45,15),start:iso(p.start,true),role:txt(p.role,50),language:txt(p.language,30)},
    read:boolmap(input.read,500),
    labs:map(input.labs,1500,x=>{
      if(!isObj(x))return;
      return {passed:bool(x.passed),passedAt:iso(x.passedAt),attempts:int(x.attempts,100000),hints:int(x.hints,100000),firstAttempt:bool(x.firstAttempt),lastAttemptAt:stamp(x.lastAttemptAt),firstPassed:bool(x.firstPassed)};
    }),
    quizzes:map(input.quizzes,500,x=>{
      if(!isObj(x))return;
      return {answers:selections(x.answers),score:int(x.score,1000),best:int(x.best,1000),attempts:int(x.attempts,10000),submitted:bool(x.submitted)};
    }),
    drafts:map(input.drafts,1500,x=>typeof x==='string'?txt(x,50000):undefined),
    notes:map(input.notes,500,x=>typeof x==='string'?txt(x,10000):undefined),
    watched:boolmap(input.watched,2000),
    days:map(input.days,1500,x=>int(x,86400),k=>!!iso(k,true)&&k.length===10),
    runs:int(input.runs,10000000),checks:int(input.checks,10000000),first:iso(input.first,true),
    diagnostic:isObj(input.diagnostic)?{score:int(diag.score,1000),total:int(diag.total,1000),date:stamp(diag.date),answers:selections(diag.answers),weakUnits:Array.isArray(diag.weakUnits)?[...new Set(diag.weakUnits.filter(n=>Number.isInteger(n)&&n>=1&&n<=12))].slice(0,12):[]}:null,
    bookmarks:boolmap(input.bookmarks,1500),
    reviews:map(input.reviews,1500,x=>isObj(x)?dateFields(x):undefined),
    mock:map(input.mock,200,x=>isObj(x)?{startedAt:stamp(x.startedAt),completedAt:stamp(x.completedAt),score:int(x.score,10000),total:int(x.total,10000),answers:map(x.answers,250,v=>typeof v==='string'?txt(v,10000):Number.isInteger(v)?int(v,1000):undefined),passed:boolmap(x.passed,250)}:undefined),
    cases:map(input.cases,100,x=>isObj(x)?{notes:txt(x.notes,10000),completedAt:stamp(x.completedAt)}:undefined),
    videoPositions:map(input.videoPositions,2000,x=>num(x,7200)),
    firstRun:input.firstRun===true||!!stamp(input.firstRun),
    activated:bool(input.activated),
    preferences:{theme:['dark','light','system'].includes(prefs.theme)?prefs.theme:'system',editorSize:int(prefs.editorSize,32,16,12)}
  };
}
export function stateMetrics(s){
  const lessonsStudied=Object.keys(s.read).filter(k=>/^([1-9]|1[0-2])-[1-4]$/.test(k)&&s.read[k]).length;
  const practicePasses=Object.values(s.labs).filter(x=>x.passed).length;
  const unitsPassed=Array.from({length:12},(_,i)=>i+1).filter(n=>s.labs['unit-'+n]?.passed&&s.quizzes['unit-'+n]?.best>=3).length;
  return {lessonsStudied,practicePasses,unitsPassed,firstQuery:s.runs>0||!!s.firstRun,activated:s.runs>0||lessonsStudied>0||practicePasses>0||!!s.diagnostic?.date};
}
