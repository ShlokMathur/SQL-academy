const el=id=>document.getElementById(id)
function test(sql,ref){
return new Promise(resolve=>{
const worker=new Worker('../engine.js')
let actual
const finish=(...args)=>{clearTimeout(timer);worker.terminate();resolve(args)}
const timer=setTimeout(()=>finish('Timed out','Try running this query in the editor.'),15000)
worker.onerror=()=>finish('Engine unavailable','Reload and try again.')
worker.onmessage=({data:r})=>{
if(r.error)return finish('SQL error',r.error)
if(!actual){actual=r;worker.postMessage(ref);return}
const a=actual.values,b=r.values
if(actual.columns.length!==r.columns.length||a.length!==b.length)return finish('Size differs','Your result has '+a.length+' rows and '+actual.columns.length+' columns. Expected '+b.length+' rows and '+r.columns.length+' columns.')
const i=a.findIndex((row,j)=>JSON.stringify(row)!==JSON.stringify(b[j]))
if(i>=0)return finish('Values or order differ','First difference at row '+(i+1)+'\nYour row: '+JSON.stringify(a[i])+'\nExpected: '+JSON.stringify(b[i]))
finish('Matched',a.length+' rows match on this dataset. Other datasets may expose edge cases.')
}
worker.postMessage(sql)
})}
async function review(){
let passed=0,checked=0,report=[]
for(let i=0;i<9;i++){
const title='Q'+(i+1)+' · '+questions[i][0]
let sql=''
try{sql=(localStorage.getItem('aisleq'+i)||'').trim()}catch{el('score').textContent='Browser storage is unavailable';return}
let box=document.createElement('details')
box.innerHTML='<summary><span></span><b>Checking…</b></summary><pre></pre>'
box.querySelector('span').textContent=title
el('rows').append(box)
const saved=sql&&sql!=='SELECT *\nFROM users\nLIMIT 10;'
if(saved)checked++
const [status,detail]=saved?await test(sql,questions[i][4]):['No answer',sql?'Starter query only':'No saved draft here']
const badge=box.querySelector('b')
badge.textContent=status
if(status==='Matched'){passed++;badge.style.color='#80e8c8'}
box.querySelector('pre').textContent=detail+'\n\n'+sql
report.push([title,status,detail,sql].join('\n'))
el('score').textContent=passed+' matched · '+checked+' checked · '+(i+1-checked)+' missing'
}
const btn=el('copy')
btn.disabled=!checked
btn.onclick=async()=>{let text=report.join('\n\n');try{await navigator.clipboard.writeText(text);btn.textContent='Copied · paste into chat'}catch{let area=document.createElement('textarea');area.value=text;area.style.width='100%';btn.after(area);area.select();btn.textContent='Press Ctrl+C to copy'}}
}
review()
