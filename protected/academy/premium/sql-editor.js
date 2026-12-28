/* Small original SQLite syntax highlighter and conservative formatter. */
(function(){
const keys='SELECT FROM WHERE JOIN LEFT RIGHT INNER OUTER FULL CROSS ON USING AS WITH RECURSIVE GROUP BY HAVING ORDER ASC DESC LIMIT OFFSET DISTINCT UNION ALL INTERSECT EXCEPT CASE WHEN THEN ELSE END AND OR NOT NULL IS IN BETWEEN LIKE GLOB EXISTS CREATE TABLE VIEW INDEX DROP ALTER ADD COLUMN PRIMARY KEY FOREIGN REFERENCES UNIQUE CHECK DEFAULT INSERT INTO VALUES UPDATE SET DELETE BEGIN COMMIT ROLLBACK TRANSACTION OVER PARTITION ROWS RANGE UNBOUNDED PRECEDING FOLLOWING CURRENT ROW CAST COLLATE EXPLAIN QUERY PLAN RETURNING FILTER'.split(' ');
const functions='COUNT SUM AVG MIN MAX ROUND COALESCE NULLIF IFNULL DATE DATETIME STRFTIME JULIANDAY LENGTH LOWER UPPER TRIM SUBSTR REPLACE DENSE_RANK RANK ROW_NUMBER LAG LEAD NTILE FIRST_VALUE LAST_VALUE GROUP_CONCAT ABS RANDOM TYPEOF'.split(' ');
window.ACADEMY_SQL_WORDS=[...keys,...functions];
if(window.CodeMirror){CodeMirror.defineMode('academy-sql',()=>({startState:()=>({block:false}),token(stream,s){if(s.block){if(stream.skipTo('*/')){stream.match('*/');s.block=false}else stream.skipToEnd();return 'comment'}if(stream.eatSpace())return null;if(stream.match('--')){stream.skipToEnd();return 'comment'}if(stream.match('/*')){s.block=true;return 'comment'}if(stream.match(/^(?:'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\])/))return 'string';if(stream.match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i))return 'number';if(stream.match(/^[a-z_][a-z0-9_]*/i)){let w=stream.current().toUpperCase();return keys.includes(w)?'keyword':functions.includes(w)?'builtin':null}if(stream.match(/^[<>!=|+*/%-]+/))return 'operator';stream.next();return null}}));}
window.academyFormatSQL=function(sql){const token=/('(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\n]*|\/\*[\s\S]*?\*\/|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;let result=String(sql).replace(token,t=>/^[A-Za-z_]/.test(t)&&keys.includes(t.toUpperCase())?t.toUpperCase():t);return result.trim()}
})();

/* V7: browser-local IDE library, bounded custom dataset parsing, and context completion.
 * Query history and snippets are scoped to the current guest/account storage key.
 * They are not sent to the server. Never put production credentials or private data here. */
const IDE_V7=(()=>{
 'use strict';
 const STORE_LIMITS={history:40,snippets:24,sql:20000,customBytes:200000,customCols:30,customRows:1000};
 const blank=()=>({history:[],snippets:[],timer:null});
 function validateStore(x){
  if(!x||typeof x!=='object')return blank();
  const history=Array.isArray(x.history)?x.history.filter(v=>v&&typeof v.sql==='string'&&v.sql.length<=STORE_LIMITS.sql&&typeof v.key==='string'&&typeof v.when==='string').slice(0,STORE_LIMITS.history):[];
  const snippets=Array.isArray(x.snippets)?x.snippets.filter(v=>v&&typeof v.name==='string'&&v.name.length<=60&&typeof v.sql==='string'&&v.sql.length<=STORE_LIMITS.sql).slice(0,STORE_LIMITS.snippets):[];
  const t=x.timer;
  const timer=t&&typeof t.id==='string'&&Number.isFinite(t.ends)&&Number.isFinite(t.started)?{id:t.id,ends:t.ends,started:t.started,done:!!t.done,seed:Number.isInteger(t.seed)&&t.seed>0?t.seed:null,result:typeof t.result==='string'?t.result.slice(0,80):''}:null;
  return {history,snippets,timer}
 }
 function storageName(key){return String(key)+'-ide-v7'}
 function load(key){try{return validateStore(JSON.parse(localStorage.getItem(storageName(key))||'null'))}catch{return blank()}}
 function write(key,data){try{localStorage.setItem(storageName(key),JSON.stringify(validateStore(data)));return true}catch{return false}}
 function history(key,entry){
  if(!entry||!entry.sql||entry.sql.length>STORE_LIMITS.sql)return true;
  const data=load(key);data.history.unshift({...entry,sql:entry.sql.slice(0,STORE_LIMITS.sql),key:String(entry.key).slice(0,110),when:new Date().toISOString()});return write(key,data)
 }
 function scalar(v){
  if(v===null||typeof v==='string'||typeof v==='number'&&Number.isFinite(v))return v;
  if(typeof v==='boolean')return v?1:0;
  throw Error('Dataset cells must contain text, finite numbers, booleans or null; nested values are not supported.')
 }
 function csvCells(text){
  const rows=[];let row=[],field='',quoted=false,afterQuote=false;
  const push=()=>{row.push(field);field='';afterQuote=false};
  const line=()=>{push();rows.push(row);row=[];if(rows.length>1001)throw Error('CSV can contain at most 1,000 data rows.')};
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}else field+=c;continue}
   if(c==='"'&&!field&&!afterQuote){quoted=true;continue}
   if(c===','){push();continue}
   if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue}
   if(afterQuote||c==='"')throw Error('CSV has an invalid quoted value; quote a complete cell and escape double quotes as two double quotes.');
   field+=c;
  }
  if(quoted)throw Error('CSV has an unclosed quoted cell.');
  if(row.length||field||afterQuote)line();
  return rows;
 }
 function csvScalar(v){if(v==='')return null;if(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v)&&v.length<=16){let n=Number(v);if(Number.isFinite(n)&&(!Number.isInteger(n)||Number.isSafeInteger(n)))return n}return v}
 function normalizeDataset(input){
  if(!input||!Array.isArray(input.columns)||!Array.isArray(input.rows))throw Error('Dataset requires columns and rows.');
  const columns=input.columns.map(c=>typeof c==='string'?c.trim():c),rows=input.rows.map(r=>Array.isArray(r)?r.map(scalar):r);
  if(!columns.length||columns.length>STORE_LIMITS.customCols||rows.length>STORE_LIMITS.customRows)throw Error('Limit is 30 columns and 1,000 rows.');
  if(columns.some(c=>typeof c!=='string'||!/^[a-z_]\w{0,47}$/i.test(c))||new Set(columns.map(c=>c.toLowerCase())).size!==columns.length)throw Error('Headers must be unique and use 1–48 letters, numbers or underscores, starting with a letter or underscore.');
  if(rows.some(r=>!Array.isArray(r)||r.length!==columns.length))throw Error('Every row must have the same number of columns as the header.');
  if(rows.some(r=>r.some(v=>typeof v==='string'&&v.length>10000))||JSON.stringify({columns,rows}).length>STORE_LIMITS.customBytes)throw Error('Dataset exceeds 200,000 characters or the 10,000-character cell limit.');
  return {columns,rows}
 }
 function parseDataset(text){
  text=String(text||'').replace(/^\uFEFF/,'');
  if(!text.trim())throw Error('Paste CSV (first row headers) or a JSON array of objects.');
  if(text.length>STORE_LIMITS.customBytes)throw Error('Dataset exceeds 200,000 characters.');
  if(/^[\s]*[\[{]/.test(text)){
   let data;try{data=JSON.parse(text)}catch{throw Error('Invalid JSON. Use a JSON array of objects or {"columns":[],"rows":[]}.')}
   if(Array.isArray(data)){
    if(!data.length||!data[0]||typeof data[0]!=='object'||Array.isArray(data[0]))throw Error('JSON must contain at least one object, or a columns/rows object.');
    const columns=Object.keys(data[0]);
    if(data.some(r=>!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==columns.length||columns.some(c=>!Object.prototype.hasOwnProperty.call(r,c))))throw Error('Every JSON record must have the same keys; use null for missing values.');
    return normalizeDataset({columns,rows:data.map(r=>columns.map(c=>r[c]))});
   }
   return normalizeDataset(data);
  }
  const csv=csvCells(text);return normalizeDataset({columns:csv.shift()||[],rows:csv.map(r=>r.map(csvScalar))});
 }
 function schemaChoices(sql,before,schema,keywords){
  const token=(before.match(/[\w.]+$/)||[''])[0],qualifier=token.includes('.')?token.slice(0,token.lastIndexOf('.')):null,fragment=qualifier?token.slice(token.lastIndexOf('.')+1):token;
  const aliases={};let match;
  const tables=Object.keys(schema),upper=new Set(keywords.map(v=>v.toUpperCase()));
  const re=/\b(?:from|join)\s+([a-z_]\w*)/gi;
  while((match=re.exec(sql))){let table=tables.find(t=>t.toLowerCase()===match[1].toLowerCase()),alias=sql.slice(re.lastIndex).match(/^\s+(?:as\s+)?([a-z_]\w*)/i)?.[1];if(table){aliases[table.toLowerCase()]=table;if(alias&&!upper.has(alias.toUpperCase()))aliases[alias.toLowerCase()]=table}}
  let choices;
  if(qualifier){let table=aliases[qualifier.toLowerCase()]||tables.find(t=>t.toLowerCase()===qualifier.toLowerCase());choices=table?schema[table]:[]}
  else if(/\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+\w*$/i.test(before)){choices=tables}
  else{choices=[...new Set([...keywords,...tables,...Object.values(schema).flat(),...Object.keys(aliases)])]}
  const query=fragment.toLowerCase();
  return {fragment,choices:choices.filter(x=>x.toLowerCase().includes(query)).sort((a,b)=>Number(!a.toLowerCase().startsWith(query))-Number(!b.toLowerCase().startsWith(query))||a.localeCompare(b)).slice(0,300)}
 }
 return {STORE_LIMITS,storageName,load,write,history,parseDataset,normalizeDataset,schemaChoices};
})();
let IDE_CUSTOM={key:null,data:null,source:''};
function ideCustomTable(){return IDE_CUSTOM.key===storageKey?IDE_CUSTOM.data:null}
function ideClearAccount(key){try{localStorage.removeItem(IDE_V7.storageName(key))}catch{}if(IDE_CUSTOM.key===key)IDE_CUSTOM={key:null,data:null,source:''}}
function ideEditorValue(editor){return editor?.getValue?editor.getValue():editor?.value||''}
function ideRecordRun(key,cfg,sql,outcome,elapsed){
 if(cfg.exam||cfg.drillTimed||!sql)return;
 const ok=IDE_V7.history(storageKey,{key,sql,outcome:String(outcome).slice(0,80),elapsed:Math.max(0,elapsed||0)});
 if(!ok)say('Query ran successfully, but local history storage is full or unavailable.');
}
function ideEditorPanel(key){let editor=editors.get(key),ta=editor?.getWrapperElement?editor.getWrapperElement():editor;return ta?.closest('.code-panel')}
function ideLibrary(key,mode){
 const cfg=labDefs.get(key),panel=ideEditorPanel(key),editor=editors.get(key);if(!panel||!cfg||cfg.exam||cfg.drillTimed)return;
 panel.querySelector('.ide-local-library')?.remove();
 let data=IDE_V7.load(storageKey),box=document.createElement('div');
 box.className='ide-local-library';box.style.cssText='padding:12px;color:#e3f6df;border-top:1px solid #557d67';
 const native=(tag,label,click)=>{const el=document.createElement(tag);el.textContent=label;if(click){el.type='button';el.className='btn small';el.addEventListener('click',click)}return el};
 let close=()=>{box.remove();editor?.focus?.()};
 box.append(native('h3',mode==='history'?'Query history':'Saved SQL snippets'));
 box.append(native('p','Private to this browser and this account or guest. SQL text, not results, is stored here. Latest 40 runs and 24 named snippets; 20,000 characters per saved query. No clocked exam queries are recorded.'));
 let select=document.createElement('select');select.setAttribute('aria-label',mode==='history'?'Past query runs':'Saved snippets');select.size=5;select.style.cssText='width:100%;color:#153e33;background:white;padding:8px;border-radius:8px;margin-bottom:10px';
 const entries=mode==='history'?data.history:data.snippets;
 entries.forEach((x,i)=>{let opt=document.createElement('option');opt.value=String(i);opt.textContent=mode==='history'?new Date(x.when).toLocaleString()+' · '+x.outcome+' · '+x.key+' · '+x.sql.replace(/\s+/g,' ').slice(0,65):x.name+' · '+x.sql.replace(/\s+/g,' ').slice(0,65);select.append(opt)});
 if(entries.length)select.selectedIndex=0;box.append(select);
 const selected=()=>entries[Number(select.value)];
 let preview=document.createElement('pre');preview.className='sql-pre';preview.style.cssText='white-space:pre-wrap;word-break:break-word;max-height:170px;overflow:auto;color:#e3f6df';preview.textContent=selected()?.sql||'No saved entries yet.';select.addEventListener('change',()=>preview.textContent=selected()?.sql||'No saved entries yet.');box.append(preview);
 let actions=document.createElement('div');actions.className='row';box.append(actions);
 actions.append(native('button','Load selected SQL',()=>{let q=selected();if(q){setCode(key,q.sql);close();say('SQL loaded.')}}));
 if(mode==='history'){
  actions.append(native('button','Clear history',()=>{if(confirm('Clear only the query history for this browser account?')){data.history=[];if(!IDE_V7.write(storageKey,data))say('Could not clear local history.');ideLibrary(key,mode)}}));
 }else{
  const label=document.createElement('label');label.className='field';label.textContent='Name your current SQL';
  const name=document.createElement('input');name.type='text';name.maxLength=60;name.placeholder='e.g. Customer retention';name.style.color='#153e33';label.append(name);box.insertBefore(label,actions);
  actions.append(native('button','Save current SQL',()=>{let sql=ideEditorValue(editor).trim(),title=name.value.trim();if(!sql||!title){say('Enter a snippet name and SQL.');return}if(sql.length>IDE_V7.STORE_LIMITS.sql){say('Snippet is too long (20,000 characters).');return}let index=data.snippets.findIndex(x=>x.name.toLowerCase()===title.toLowerCase());if(index>=0){if(!confirm('Replace the snippet named '+title+'?'))return;data.snippets.splice(index,1)}data.snippets.unshift({name:title,sql});if(!IDE_V7.write(storageKey,data)){say('Local snippet storage unavailable.');return}say('Snippet saved on this browser.');ideLibrary(key,mode)}));
  actions.append(native('button','Delete selected',()=>{let opt=selected();if(opt&&confirm('Delete snippet '+opt.name+'?')){data.snippets.splice(Number(select.value),1);IDE_V7.write(storageKey,data);ideLibrary(key,mode)}}));
 }
 actions.append(native('button','Close',close));box.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});panel.append(box);select.focus();
}
function ideSchemaFor(cfg){
 let schema={};
 const read=(name,def)=>schema[name]=String(def||'').split(',').map(c=>c.trim().match(/^([a-z_]\w*)\s/i)?.[1]).filter(Boolean);
 if(cfg?.caseId){let c=typeof caseById==='function'?caseById(cfg.caseId):caseData().find(x=>x.id===cfg.caseId);for(let t of c?.tables||[])read(t.name,t.schema)}
 else for(let [t,s] of Object.entries(TABLES))read(t,s);
 if(cfg?.kind==='sandbox'&&ideCustomTable())schema.custom_data=ideCustomTable().columns.slice();
 return schema;
}
function ideSuggestions(key){
 const editor=editors.get(key),cfg=labDefs.get(key),panel=ideEditorPanel(key);if(!editor||!cfg||!panel)return;
 panel.querySelector('.ide-completion')?.remove();
 let sql=ideEditorValue(editor),offset=editor.getCursor&&editor.indexFromPos?editor.indexFromPos(editor.getCursor()):editor.selectionStart,
 before=sql.slice(0,offset),tokenEnd=offset+(sql.slice(offset).match(/^[a-z_0-9]*/i)?.[0].length||0),suggest=IDE_V7.schemaChoices(sql,before,ideSchemaFor(cfg),window.ACADEMY_SQL_WORDS||[]);
 let box=document.createElement('div');box.className='ide-completion';box.style.cssText='padding:12px;color:#e3f6df;border-top:1px solid #557d67';
 box.innerHTML='<label class="field">SQL autocomplete<input autocomplete="off" aria-label="Filter SQL autocomplete" style="color:#153e33;background:white" placeholder="Type to filter"></label><select size="6" aria-label="Autocomplete choices" style="width:100%;color:#153e33;background:white;padding:8px;border-radius:8px;margin:8px 0"></select><p class="small" style="color:#e3f6df">Use ↓ to move to suggestions, Enter to insert, Escape to close. Qualified names show columns for their alias.</p><div class="row"><button type="button" class="btn small">Insert</button><button type="button" class="btn small">Close</button></div>';
 const input=box.querySelector('input'),list=box.querySelector('select'),buttons=box.querySelectorAll('button');
 input.value=suggest.fragment;
 const all=IDE_V7.schemaChoices(sql,before.slice(0,before.length-suggest.fragment.length),ideSchemaFor(cfg),window.ACADEMY_SQL_WORDS||[]).choices;
 function render(){let q=input.value.toLowerCase(),choices=all.filter(x=>x.toLowerCase().includes(q)).sort((a,b)=>Number(!a.toLowerCase().startsWith(q))-Number(!b.toLowerCase().startsWith(q))||a.localeCompare(b)).slice(0,100);list.replaceChildren(...choices.map(x=>{let o=document.createElement('option');o.textContent=x;o.value=x;return o}));if(choices.length)list.selectedIndex=0}
 const close=()=>{box.remove();editor.focus?.()};
 function insert(){let word=list.value;if(!word)return;if(editor.replaceRange&&editor.posFromIndex)editor.replaceRange(word,editor.posFromIndex(offset-suggest.fragment.length),editor.posFromIndex(tokenEnd));else{editor.setRangeText(word,offset-suggest.fragment.length,tokenEnd,'end');editor.dispatchEvent(new Event('input',{bubbles:true}))}close()}
 input.addEventListener('input',render);input.addEventListener('keydown',ev=>{if(ev.key==='ArrowDown'){ev.preventDefault();list.focus()}else if(ev.key==='Enter'){ev.preventDefault();insert()}});
 list.addEventListener('dblclick',insert);list.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();insert()}});
 box.addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.preventDefault();close()}});buttons[0].onclick=insert;buttons[1].onclick=close;panel.append(box);render();input.focus();input.select();
}
function ideCustomPanel(){
 let data=ideCustomTable(),source=IDE_CUSTOM.key===storageKey?IDE_CUSTOM.source:'';
 return '<section class="panel"><h2>Custom fictional dataset</h2><p>Load CSV with a header row or JSON records into <code>custom_data</code>. 1,000 rows, 30 columns, 200 KB maximum. No uploads to the server; data stays in memory on this page. It is available only in this ungraded playground. Do not enter personal or confidential information.</p><label class="field">Paste CSV or JSON<textarea id="customDatasetText" maxlength="200000" placeholder="employee_id,team,revenue&#10;1,Sales,150&#10;2,Marketing,90">'+E(source)+'</textarea></label><div class="row"><label class="btn small">Choose CSV or JSON<input type="file" id="customDatasetFile" accept=".csv,.json,text/csv,application/json" hidden></label>'+button('Load custom table','ide-custom-load','primary')+button('Clear custom data','ide-custom-clear','secondary')+'</div><p class="small">CSV empty cells become NULL. Numeric-looking values become numbers when safe; identifiers with leading zero remain text. Mixed-type columns use SQLite text affinity. JSON supports flat records and null values.</p><div id="customDatasetStatus" role="status">'+(data?'<div class="notice good"><b>custom_data:</b> '+data.rows.length+' rows, '+data.columns.length+' columns.</div>'+ideCustomPreview(data):'No custom table loaded.')+'</div></section>';
}
function ideCustomPreview(data){
 return '<div class="table-wrap"><table class="data-table"><thead><tr>'+data.columns.map(c=>'<th scope="col">'+E(c)+'</th>').join('')+'</tr></thead><tbody>'+data.rows.slice(0,5).map(r=>'<tr>'+r.map(v=>'<td>'+E(v===null?'NULL':v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+button('Run sample SELECT','ide-custom-select','small primary');
}
function ideHandleCustom(op){
 let slot=$('customDatasetStatus'),input=$('customDatasetText');if(!slot||!input)return;
 if(op==='ide-custom-load'){
  try{let data=IDE_V7.parseDataset(input.value);IDE_CUSTOM={key:storageKey,data,source:input.value};slot.innerHTML='<div class="notice good">Loaded custom_data with '+data.rows.length+' rows and '+data.columns.length+' columns.</div>'+ideCustomPreview(data);say('Custom table loaded locally.')}catch(err){slot.textContent=err.message+(ideCustomTable()?' The previous valid table remains loaded.':'');}
 }else if(op==='ide-custom-clear'){IDE_CUSTOM={key:storageKey,data:null,source:''};input.value='';slot.textContent='No custom table loaded.';say('Custom data cleared.')}
 else if(op==='ide-custom-select'&&ideCustomTable()){setCode('sandbox','SELECT * FROM custom_data LIMIT 20;');run('sandbox',false);$('result-sandbox')?.scrollIntoView({block:'center'})}
}
function ideCustomMount(){
 let file=$('customDatasetFile');if(file)file.addEventListener('change',async()=>{let f=file.files?.[0];if(!f)return;if(f.size>200000){say('Choose a file under 200 KB.');file.value='';return}try{$('customDatasetText').value=await f.text();ideHandleCustom('ide-custom-load')}catch{say('Unable to read this file.')}finally{file.value=''}})
}
function ideDiffHTML(r){
 const d=r.visibleDiff;if(!d)return '';
 const rows=(entries)=>entries.length?'<ul>'+entries.map(v=>'<li><code>'+E(JSON.stringify(v.row))+'</code> <strong>×'+v.count+'</strong></li>').join('')+'</ul>':'<p>None.</p>';
 return '<details open><summary>Visible result difference</summary><p><b>Expected columns:</b> '+E(d.expectedColumns.join(', '))+'<br><b>Your columns:</b> '+E(d.actualColumns.join(', '))+'</p><p><b>Missing rows: '+d.missing.count+'</b> (with duplicate counts)</p>'+rows(d.missing.examples)+'<p><b>Unexpected rows: '+d.unexpected.count+'</b></p>'+rows(d.unexpected.examples)+(d.ordered?'<p><b>Order matters.</b> First mismatched positions (up to six):</p>'+(d.wrongOrder.length?'<ol>'+d.wrongOrder.map(x=>'<li>Row '+x.position+' — expected <code>'+E(JSON.stringify(x.expected))+'</code>; yours <code>'+E(JSON.stringify(x.actual))+'</code>'+(x.cells.length?' · changed column(s): '+E(x.cells.map(c=>c.column).join(', ')):'')+'</li>').join('')+'</ol>':'<p>No aligned positions differ.</p>'):'<p>Order does not matter; duplicate counts do.</p>')+'<p class="small">Only the visible fixture is shown. Alternate and edge-case data remain hidden. Column aliases may differ when the requested values and order match.</p></details>';
}

/* 24 original debug-first practice drills. The broken starter is intentional.
 * Every solution is checked on all three Academy practice fixtures. */
const IDE_DRILLS=(()=>{
 const rows=[
 ['b01','Retail / e-commerce','Projection','Beginner','A missing comma','Return customer_id and name as two columns for every customer, ordered by customer_id.','SELECT customer_id name FROM customers ORDER BY customer_id;','SELECT customer_id,name FROM customers ORDER BY customer_id;','Without a comma, SQLite reads name as an alias for customer_id rather than a second selected column.',true],
 ['b02','Retail / e-commerce','NULL handling','Beginner','Unknown city is not equality','Return customer_id and city for customers whose city is missing.','SELECT customer_id,city FROM customers WHERE city = NULL;','SELECT customer_id,city FROM customers WHERE city IS NULL;','NULL means unknown, so use IS NULL rather than = NULL. A comparison with NULL is not true.',false],
 ['b03','Retail / e-commerce','Filtering','Beginner','Off-by-one price band','Return product_id and price for items costing strictly less than 500.','SELECT product_id,price FROM products WHERE price <= 500;','SELECT product_id,price FROM products WHERE price < 500;','The rule is strictly less, so 500 itself is excluded. The third fixture deliberately includes a product priced at 500.',false],
 ['b04','Retail / e-commerce','Filtering','Beginner','AND and OR precedence','Return product_id for Electronics or Clothing products priced below 1,000.','SELECT product_id FROM products WHERE category=\'Electronics\' OR category=\'Clothing\' AND price<1000;','SELECT product_id FROM products WHERE (category=\'Electronics\' OR category=\'Clothing\') AND price<1000;','AND binds more tightly than OR; parentheses apply the price filter to both categories.',false],
 ['b05','Retail / e-commerce','Distinct values','Beginner','Wrong distinct grain','Return each distinct city, including missing city as one distinct value. Exactly one column.','SELECT DISTINCT city,customer_id FROM customers;','SELECT DISTINCT city FROM customers;','DISTINCT applies to the whole output row. Including customer_id prevents repeated cities from collapsing.',false],
 ['b06','Retail / e-commerce','Aggregates','Beginner','COUNT ignores NULL','Return the number of registered customers who have a known city as known_city.','SELECT COUNT(*) AS known_city FROM customers;','SELECT COUNT(city) AS known_city FROM customers;','COUNT(*) counts rows, while COUNT(city) counts non-NULL city values.',false],
 ['b07','Finance','Arithmetic','Beginner','Integer division','Return the completed-order proportion (0 to 1) as rate. Include all orders in the denominator.','SELECT SUM(CASE WHEN status=\'completed\' THEN 1 ELSE 0 END)/COUNT(*) AS rate FROM orders;','SELECT 1.0*SUM(CASE WHEN status=\'completed\' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0) AS rate FROM orders;','Multiplying by 1.0 forces real division in SQLite. NULLIF prevents division by a zero denominator.',false],
 ['b08','HR and workforce','Sorting','Beginner','Deterministic ranking order','List employee_id and salary sorted highest salary first; ties use ascending employee_id.','SELECT employee_id,salary FROM employees ORDER BY salary,employee_id;','SELECT employee_id,salary FROM employees ORDER BY salary DESC,employee_id ASC;','DESC is necessary for highest-to-lowest ordering, and a second sort key stabilizes ties.',true],
 ['i01','Retail / e-commerce','Join grain','Intermediate','Order lines inflate order count','For each customer with at least one order item, return customer_id and number of distinct orders as orders_count.','SELECT o.customer_id,COUNT(*) AS orders_count FROM orders o JOIN order_items i ON i.order_id=o.order_id GROUP BY o.customer_id;','SELECT o.customer_id,COUNT(DISTINCT o.order_id) AS orders_count FROM orders o JOIN order_items i ON i.order_id=o.order_id GROUP BY o.customer_id;','Joining order lines creates multiple rows per order. COUNT(DISTINCT order_id) restores the requested order grain.',false],
 ['i02','Retail / e-commerce','Outer joins','Intermediate','LEFT JOIN losing customers','For every registered customer, including those with no completed orders, return customer_id and completed order count as completed_count.','SELECT c.customer_id,COUNT(o.order_id) AS completed_count FROM customers c LEFT JOIN orders o ON c.customer_id=o.customer_id WHERE o.status=\'completed\' GROUP BY c.customer_id;','SELECT c.customer_id,COUNT(o.order_id) AS completed_count FROM customers c LEFT JOIN orders o ON c.customer_id=o.customer_id AND o.status=\'completed\' GROUP BY c.customer_id;','The WHERE condition removes unmatched rows. Filter right-side eligibility in ON and count non-null order IDs.',false],
 ['i03','Finance','Payment grain','Intermediate','Failed attempts are not revenue','Return the sum of successful payment amounts as revenue. Exclude failed payments.','SELECT SUM(amount) AS revenue FROM payments;','SELECT SUM(amount) AS revenue FROM payments WHERE status=\'success\';','Payment attempts include failures; only successful amounts contribute to this definition.',false],
 ['i04','Retail / e-commerce','Grouping','Intermediate','Filter aggregate groups correctly','Return customer_id and order_count only for customers with three or more orders.','SELECT customer_id,COUNT(*) AS order_count FROM orders WHERE COUNT(*)>=3 GROUP BY customer_id;','SELECT customer_id,COUNT(*) AS order_count FROM orders GROUP BY customer_id HAVING COUNT(*)>=3;','Aggregate filters run after grouping and belong in HAVING, not WHERE.',false],
 ['i05','HR and workforce','Anti joins','Intermediate','NOT IN and NULL','Return employee_id for employees who are not listed as anybody\'s manager.','SELECT employee_id FROM employees WHERE employee_id NOT IN (SELECT manager_id FROM employees);','SELECT e.employee_id FROM employees e WHERE NOT EXISTS (SELECT 1 FROM employees d WHERE d.manager_id=e.employee_id);','A NULL in a NOT IN subquery can make comparisons unknown. NOT EXISTS correctly checks whether a report references each employee.',false],
 ['i06','Retail / e-commerce','Revenue','Intermediate','Use transaction prices','Return each order_id and gross transaction value as gross, including all order lines.','SELECT i.order_id,SUM(i.quantity*p.price) AS gross FROM order_items i JOIN products p ON i.product_id=p.product_id GROUP BY i.order_id;','SELECT order_id,SUM(quantity*unit_price) AS gross FROM order_items GROUP BY order_id;','The product table has current prices; historical transactions use the unit_price stored on each order line.',false],
 ['i07','Finance','Date functions','Intermediate','Month without year','Return month (YYYY-MM) and total successful payment amount as total for each month.','SELECT substr(paid_date,6,2) AS month,SUM(amount) AS total FROM payments WHERE status=\'success\' GROUP BY month;','SELECT substr(paid_date,1,7) AS month,SUM(amount) AS total FROM payments WHERE status=\'success\' GROUP BY month;','Grouping by month number alone mixes years. Keep YYYY-MM to preserve the calendar month identity.',false],
 ['i08','Product analytics','Date boundaries','Intermediate','January is a half-open interval','Return customer_id for signups in January 2026, excluding February 1.','SELECT customer_id FROM customers WHERE signup_date BETWEEN \'2026-01-01\' AND \'2026-02-01\';','SELECT customer_id FROM customers WHERE signup_date >= \'2026-01-01\' AND signup_date < \'2026-02-01\';','BETWEEN includes both endpoints. A half-open range avoids overlapping month boundary records.',false],
 ['a01','HR and workforce','Window functions','Advanced','Dense ranking without gaps','Return employee_id, department and dense_salary_rank within each department, lowest salary first, no skipped ranks after ties.','SELECT employee_id,department,RANK() OVER(PARTITION BY department ORDER BY salary ASC) AS dense_salary_rank FROM employees;','SELECT employee_id,department,DENSE_RANK() OVER(PARTITION BY department ORDER BY salary ASC) AS dense_salary_rank FROM employees;','DENSE_RANK gives tied salaries the same rank but does not skip the next distinct salary rank.',false],
 ['a02','Finance','Window functions','Advanced','Running total must be ordered','Return payment_id and cumulative successful payment amount as running_total in payment_id order.','SELECT payment_id,SUM(amount) OVER() AS running_total FROM payments WHERE status=\'success\' ORDER BY payment_id;','SELECT payment_id,SUM(amount) OVER(ORDER BY payment_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM payments WHERE status=\'success\' ORDER BY payment_id;','The window ORDER BY and frame define accumulation. An unordered window returns the entire total on every row.',true],
 ['a03','Product analytics','Distinct values','Advanced','Repeated activity is not unique users','Return event_date and the number of distinct app-opening customers as opener_count for each date with app_open.','SELECT event_date,COUNT(*) AS opener_count FROM events WHERE event_type=\'app_open\' GROUP BY event_date;','SELECT event_date,COUNT(DISTINCT customer_id) AS opener_count FROM events WHERE event_type=\'app_open\' GROUP BY event_date;','A user may open the app several times on one date. Count distinct customer IDs at date grain.',false],
 ['a04','Product analytics','Cohorts','Advanced','Negative days since signup','Return event_id and nonnegative days_since_signup for events at or after their customer signup date.','SELECT e.event_id,CAST(julianday(c.signup_date)-julianday(e.event_date) AS INTEGER) AS days_since_signup FROM events e JOIN customers c ON e.customer_id=c.customer_id WHERE e.event_date>=c.signup_date;','SELECT e.event_id,CAST(julianday(e.event_date)-julianday(c.signup_date) AS INTEGER) AS days_since_signup FROM events e JOIN customers c ON e.customer_id=c.customer_id WHERE e.event_date>=c.signup_date;','Subtract the earlier signup date from the later activity date, not the opposite. Exclude before-signup events.',false],
 ['a05','Finance','Join grain','Advanced','Double-counted payment attempts','Return order_id and total successful payment amount as paid for each order with at least one successful payment.','SELECT p.order_id,SUM(p.amount) AS paid FROM payments p JOIN order_items i ON p.order_id=i.order_id WHERE p.status=\'success\' GROUP BY p.order_id;','SELECT order_id,SUM(amount) AS paid FROM payments WHERE status=\'success\' GROUP BY order_id;','Joining payment attempts to order lines can multiply payments. The required amount is already present at payment grain.',false],
 ['a06','Product analytics','Window functions','Advanced','Previous event for the same user','Return event_id and prior event_date as previous_date for the same customer, ordered by event date and event ID. Include NULL for each first event.','SELECT event_id,LAG(event_date) OVER(ORDER BY event_date,event_id) AS previous_date FROM events;','SELECT event_id,LAG(event_date) OVER(PARTITION BY customer_id ORDER BY event_date,event_id) AS previous_date FROM events;','PARTITION BY customer_id prevents one customer from inheriting another customer\'s prior event.',false],
 ['a07','Retail / e-commerce','Group and join','Advanced','Missing zero-order cities','For each known city represented by registered customers, return city and number of customers with at least one order as buying_customers. Include zero if nobody ordered.','SELECT c.city,COUNT(o.customer_id) AS buying_customers FROM customers c LEFT JOIN orders o ON c.customer_id=o.customer_id WHERE c.city IS NOT NULL GROUP BY c.city;','SELECT c.city,COUNT(DISTINCT o.customer_id) AS buying_customers FROM customers c LEFT JOIN orders o ON c.customer_id=o.customer_id WHERE c.city IS NOT NULL GROUP BY c.city;','COUNT(DISTINCT o.customer_id) counts purchasers rather than their order rows; LEFT JOIN retains zero-order cities.',false],
 ['a08','Product analytics','Funnel metrics','Advanced','Denominator is the opener cohort','Return the proportion of registered app-opening customers who also had a purchase event on any date as conversion_rate. The denominator is distinct registered app openers.','SELECT 1.0*COUNT(CASE WHEN event_type=\'purchase\' THEN 1 END)/NULLIF(COUNT(CASE WHEN event_type=\'app_open\' THEN 1 END),0) AS conversion_rate FROM events;','WITH f AS (SELECT c.customer_id,MAX(CASE WHEN e.event_type=\'app_open\' THEN 1 ELSE 0 END) AS opened,MAX(CASE WHEN e.event_type=\'purchase\' THEN 1 ELSE 0 END) AS purchased FROM customers c LEFT JOIN events e ON c.customer_id=e.customer_id GROUP BY c.customer_id) SELECT 1.0*SUM(CASE WHEN opened=1 AND purchased=1 THEN 1 ELSE 0 END)/NULLIF(SUM(opened),0) AS conversion_rate FROM f;','Build one row per customer with flags. Only purchasers inside the opener population count toward the numerator; repeated events must not inflate either metric.',false]
 ];
 return rows.map(([id,industry,topic,difficulty,title,prompt,starter,solution,why,ordered])=>({id,industry,topic,difficulty,title,prompt,starter,solution,why,ordered}));
})();
const IDE_DRILL_FILTERS={industry:'all',topic:'all',difficulty:'all'};
function ideDrillFiltered(){return IDE_DRILLS.filter(q=>Object.entries(IDE_DRILL_FILTERS).every(([k,v])=>v==='all'||q[k]===v))}
function ideDrillTimer(id){let t=IDE_V7.load(storageKey).timer;return t?.id===id?t:null}
function ideDrillActive(id){let t=ideDrillTimer(id);return !!(t&&!t.done&&Date.now()<t.ends)}
function ideDrillSeed(id){let t=ideDrillTimer(id);return ideDrillActive(id)?t.seed:null}
function ideDrillDone(id,result='Timed attempt ended'){let data=IDE_V7.load(storageKey);if(data.timer?.id===id&&!data.timer.done){data.timer.done=true;data.timer.result=result;IDE_V7.write(storageKey,data)}}
function ideTimedPass(id){if(!ideDrillActive(id))return;ideDrillDone(id,'Passed within 5 minutes');let el=$('drillTimer');if(el){el.id='drillTimerCompleted';el.textContent='✓ Timed drill passed'}say('Timed drill passed!')}
function idePracticeIndustry(q){
 let sql=String(q?.solution||'').toLowerCase(),topic=String(q?.topic||'').toLowerCase();
 if(/index|transaction|schema|normalization|constraint|ddl|database foundation/.test(topic)&&q?.role==='Data Engineer')return 'Cross-industry SQL';
 if(/\bemployees\b/.test(sql))return 'HR and workforce';
 if(/\bevents\b/.test(sql))return 'Product analytics';
 if(/\bpayments\b/.test(sql))return 'Finance';
 return 'Retail / e-commerce';
}
function ideDrillPage(id){
 if(id){let q=IDE_DRILLS.find(x=>x.id===id);if(!q)return heading('DEBUG CHALLENGE','Problem not found','Choose a challenge from the library.')+link('Back to drills','#drills','primary');
  const key='drill-'+q.id,t=ideDrillTimer(id),timed=ideDrillActive(id),p=state.labs[key]||{};if(t&&!t.done&&!timed){ideDrillDone(id,'Time expired');t.result='Time expired'}
  return heading('FIX THE QUERY · '+q.difficulty,q.title,q.industry+' · '+q.topic+' · Original fictional drill')+'<section class="panel"><div class="row between"><span class="pill">'+(p.passed?'✓ Passed':'Debug practice')+'</span>'+(timed?'<strong id="drillTimer" role="timer" data-drill-id="'+E(id)+'">'+Math.ceil((t.ends-Date.now())/1000)+' seconds left</strong>':t?'<span class="pill">'+E(t.result||'Timed practice finished')+'</span>':'<span class="pill">Self-paced</span>')+'</div><p>'+E(q.prompt)+'</p><div class="notice">The starting query is intentionally broken. Run it, inspect its output, fix the mistake, then check your solution on three fictional fixtures. '+(timed?'The visible dataset has been randomized. Hints and solution are hidden during the five-minute challenge. This is unproctored practice.':'No timer required; try independently first.')+'</div>'+codebox(key,{...q,drillTimed:timed},'exercise')+((timed)?button('End timed attempt','ide-drill-end:'+q.id,'small'):'<details><summary>Review corrected query after trying</summary><pre class="sql-pre explain">'+E(q.solution)+'</pre><p>'+E(q.why)+'</p></details>')+'<div class="row">'+link('All drills','#drills','small')+button('Start new 5-minute attempt','ide-drill-start:'+q.id,'small primary')+'</div></section>';
 }
 const list=ideDrillFiltered(),select=(k,title)=>'<label class="field">'+title+'<select id="drillFilter-'+k+'"><option value="all">All</option>'+[...new Set(IDE_DRILLS.map(x=>x[k]))].sort().map(x=>'<option value="'+E(x)+'" '+(IDE_DRILL_FILTERS[k]===x?'selected':'')+'>'+E(x)+'</option>').join('')+'</select></label>';
 return heading('DEBUGGER AND TIMED DRILLS','Fix the broken query','24 original drills teach common SQL errors and analytical traps. Every corrected answer runs against three independent fixtures.')+'<section class="panel"><div class="form-fields">'+select('industry','Business area')+select('topic','Topic')+select('difficulty','Difficulty')+button('Apply filters','ide-drill-filter','primary')+'</div><p>'+list.length+' matching challenges · '+IDE_DRILLS.filter(q=>state.labs['drill-'+q.id]?.passed).length+'/'+IDE_DRILLS.length+' passed.</p>'+button('Random 5-minute challenge','ide-drill-random','primary')+'<p class="small">The random challenge uses the chosen filters. Timing is for practice, not a proctored assessment.</p></section>'+(list.length?'<div class="cards">'+list.map(q=>'<article class="card"><div class="row between"><span class="pill">'+E(q.difficulty)+'</span><span class="pill">'+(state.labs['drill-'+q.id]?.passed?'Passed':'To do')+'</span></div><h3>'+E(q.title)+'</h3><p>'+E(q.industry+' · '+q.topic)+'</p>'+link('Open drill','#drills/'+q.id,'primary small')+'</article>').join('')+'</div>':'<div class="empty">No matching drills. Adjust filters.</div>');
}
function ideStartTimed(id){let q=IDE_DRILLS.find(x=>x.id===id);if(!q)return;if(ideDrillActive(id)&&!confirm('Restart this timed drill?'))return;let data=IDE_V7.load(storageKey);data.timer={id,started:Date.now(),ends:Date.now()+300000,done:false,seed:1+Math.floor(Math.random()*2147483646),result:''};if(!IDE_V7.write(storageKey,data)){say('Local storage unavailable; the timer cannot start.');return}state.drafts['drill-'+id]=q.starter;save();if(route==='drills/'+id)render();else location.hash='drills/'+id}
function ideDrillAction(op,k){
 if(op==='ide-drill-filter'){for(let f of Object.keys(IDE_DRILL_FILTERS))IDE_DRILL_FILTERS[f]=$('drillFilter-'+f)?.value||'all';render();return true}
 if(op==='ide-drill-random'){let list=ideDrillFiltered();if(!list.length){say('No matching drills.');return true}let unseen=list.filter(q=>!state.labs['drill-'+q.id]?.attempts);if(unseen.length)list=unseen;ideStartTimed(list[Math.floor(Math.random()*list.length)].id);return true}
 if(op==='ide-drill-start'){ideStartTimed(k);return true}
 if(op==='ide-drill-end'){ideDrillDone(k);stop('drill-'+k);render();return true}
 return false;
}
setInterval(()=>{const el=document.getElementById('drillTimer');if(!el)return;const id=el.dataset.drillId,t=ideDrillTimer(id);if(!t||t.done||Date.now()>=t.ends){ideDrillDone(id,'Time expired');stop('drill-'+id);render();return}let seconds=Math.ceil((t.ends-Date.now())/1000);el.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')},1000);
