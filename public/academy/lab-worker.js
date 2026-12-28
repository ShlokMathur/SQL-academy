importScripts('../sql-asm.js','dataset.js','/api/content/academy/premium/cases.js?v=9','premium/practice-fixture.js');
const ready=initSqlJs();
const LIMITS=Object.freeze({sql:50000,statements:80,rows:10000,cells:50000,bytes:1500000,cellBytes:64000,customRows:1000,customCols:30,customBytes:200000});
const NORMALIZE=v=>typeof v==='number'?(Number.isFinite(v)?(Number.isFinite(v*1e7)?Math.round(v*1e7)/1e7:v):{sqlNumber:String(v)}):ArrayBuffer.isView(v)?Array.from(v):v;
const rowKey=row=>JSON.stringify(row.map(NORMALIZE));
const displayCell=v=>ArrayBuffer.isView(v)?'<BLOB '+v.byteLength+' bytes>':v;
const displayRow=row=>row.map(displayCell);
function validateSQL(sql){
 if(typeof sql!=='string'||!sql.trim())throw Error('Enter a SQL statement.');
 if(sql.length>LIMITS.sql)throw Error('Query too large for this lab (50,000 characters maximum).');
 // Comments and quoted literals are not executable tokens. Keep storage/memory settings
 // under the lab's control and do not open external database files.
 const tokens=sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\n]*|\/\*[\s\S]*?\*\//g,' ');
 if(/\b(?:attach|detach)\b|\bvacuum\s+into\b/i.test(tokens))throw Error('External database files are not allowed in the isolated learning lab.');
 if(/\bpragma\s+(?:\w+\s*\.\s*)?(?:hard_heap_limit|soft_heap_limit|max_page_count|page_size|cache_size|journal_mode|temp_store|mmap_size)\b/i.test(tokens))throw Error('Storage and memory PRAGMA settings are controlled by the learning lab.');
}
function validateCustomTable(input){
 if(!input||!Array.isArray(input.columns)||!Array.isArray(input.rows))throw Error('Custom dataset must contain columns and rows.');
 const columns=input.columns,rows=input.rows;
 if(!columns.length||columns.length>LIMITS.customCols||rows.length>LIMITS.customRows)throw Error('Custom dataset limit: 30 columns and 1,000 rows.');
 if(columns.some(c=>typeof c!=='string'||!/^\w{1,48}$/.test(c)||!/^[_a-z]/i.test(c))||new Set(columns.map(x=>x.toLowerCase())).size!==columns.length)throw Error('Use unique column names containing letters, numbers or underscores, starting with a letter or underscore.');
 if(rows.some(r=>!Array.isArray(r)||r.length!==columns.length||r.some(v=>!(v===null||typeof v==='string'||typeof v==='number'&&Number.isFinite(v)))))throw Error('Every row must match the header and contain only text, finite numbers or null.');
 if(JSON.stringify(input).length>LIMITS.customBytes||rows.some(r=>r.some(v=>typeof v==='string'&&v.length>10000)))throw Error('Custom dataset exceeds the 200,000-character limit or 10,000-character cell limit.');
 return {columns,rows};
}
function seedCustom(db,input){
 const {columns,rows}=validateCustomTable(input);
 // SQLite column names are quoted, and values are bound instead of concatenated.
 const types=columns.map((_,i)=>rows.some(r=>r[i]!==null)&&rows.every(r=>r[i]===null||typeof r[i]==='number')?'NUMERIC':'TEXT');
 db.run('CREATE TABLE custom_data ('+columns.map((c,i)=>'"'+c+'" '+types[i]).join(',')+');');
 const s=db.prepare('INSERT INTO custom_data VALUES ('+columns.map(()=>'?').join(',')+');');
 try{for(const row of rows)s.run(row)}finally{s.free()}
}
function estimateCell(v){return typeof v==='string'?v.length*2:ArrayBuffer.isView(v)?v.byteLength:16}
function randomizePractice(db,seed){
 let n=seed>>>0,rand=m=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)%m};
 const cities=['Delhi','Mumbai','Pune','Chennai','Bangalore',null];
 for(let id of [1,2,3,4])db.run('UPDATE customers SET city=? WHERE customer_id=?',[cities[rand(cities.length)],id]);
 for(let id of [1,3,4,8])db.run('UPDATE products SET price=? WHERE product_id=?',[100+50*rand(44),id]);
 for(let id of [2,3,4,6])db.run('UPDATE employees SET salary=? WHERE employee_id=?',[45000+5000*rand(14),id]);
 for(let i=0;i<3;i++){
  let id=1+rand(10);
  db.run("INSERT INTO events SELECT ?,customer_id,event_date,event_type FROM events WHERE customer_id=? AND event_type='app_open' ORDER BY event_id LIMIT 1",[5000+i,id]);
 }
}
function execute(SQL,sql,variant=0,caseId=null,practice=false,custom=null,seed=null){
 validateSQL(sql);
 let db=new SQL.Database();
 try{
  // SQLite heap cap protects internal allocations; the UI independently terminates
  // the entire Worker if total runtime exceeds 10 seconds.
  db.run('PRAGMA hard_heap_limit=33554432; PRAGMA soft_heap_limit=16777216; PRAGMA max_page_count=4096;');
  if(caseId)seedCaseDatabase(db,caseId,variant);else if(practice)seedPracticeDatabase(db,variant);else seedDatabase(db,variant);
  if(practice&&variant===0&&seed!==null)randomizePractice(db,seed);
  if(custom)seedCustom(db,custom);
  let result=null,statements=0,totalCells=0,totalBytes=0;
  for(const stmt of db.iterateStatements(sql)){
   if(++statements>LIMITS.statements)throw Error('Too many statements for one run; limit is 80.');
   const columns=stmt.getColumnNames(),values=[];
   while(stmt.step()){
    if(columns.length){
     if(values.length>=LIMITS.rows)throw Error('Query returned too many rows for this lab; add LIMIT (10,000 rows maximum).');
     const row=stmt.get();totalCells+=row.length;
     if(totalCells>LIMITS.cells)throw Error('Query returned too many cells; select fewer columns or add LIMIT.');
     for(const v of row){
      const bytes=estimateCell(v);
      if(bytes>LIMITS.cellBytes)throw Error('A result cell is too large; return a shorter string or blob.');
      totalBytes+=bytes;
      if(totalBytes>LIMITS.bytes)throw Error('Result is too large for this lab; return fewer rows or smaller values.');
     }
     values.push(row);
    }
   }
   if(columns.length)result={columns,values};
  }
  return result||{columns:[],values:[],message:'Statement completed. Add a SELECT to see rows.'}
 }finally{db.close()}
}
function same(a,b,ordered){
 if(a.columns.length!==b.columns.length||a.values.length!==b.values.length)return false;
 let x=a.values.map(rowKey),y=b.values.map(rowKey);
 if(!ordered){x.sort();y.sort()}return x.every((v,i)=>v===y[i])
}
function visibleDiff(actual,expected,ordered){
 const count=rows=>{let m=new Map();for(const row of rows){let k=rowKey(row);let v=m.get(k);if(v)v.count++;else m.set(k,{row,count:1})}return m};
 const a=count(actual.values),b=count(expected.values);
 const delta=(from,to)=>{let count=0,examples=[];for(let [k,v] of from){let n=v.count-(to.get(k)?.count||0);if(n>0){count+=n;if(examples.length<6)examples.push({row:displayRow(v.row.slice(0,20)),count:n})}}return {count,examples}};
 let wrongOrder=[];
 if(ordered)for(let i=0;i<Math.min(actual.values.length,expected.values.length)&&wrongOrder.length<6;i++){
  if(rowKey(actual.values[i])!==rowKey(expected.values[i])){
   let cells=[];for(let j=0;j<Math.min(actual.values[i].length,expected.values[i].length)&&cells.length<8;j++)if(JSON.stringify(NORMALIZE(actual.values[i][j]))!==JSON.stringify(NORMALIZE(expected.values[i][j])))cells.push({column:j+1,actual:displayCell(actual.values[i][j]),expected:displayCell(expected.values[i][j])});
   wrongOrder.push({position:i+1,actual:displayRow(actual.values[i].slice(0,20)),expected:displayRow(expected.values[i].slice(0,20)),cells})
  }
 }
 return {actualColumns:actual.columns.slice(0,20),expectedColumns:expected.columns.slice(0,20),actualCount:actual.values.length,expectedCount:expected.values.length,missing:delta(b,a),unexpected:delta(a,b),ordered:!!ordered,wrongOrder};
}
function classifyError(message){
 let text=String(message||'Unknown error');
 if(/no such table/i.test(text))return {kind:'Unknown table',tip:'Check the schema and table name. If using custom data, load it first in SQL Playground.'};
 if(/no such column|ambiguous column/i.test(text))return {kind:'Column reference',tip:'Check exact column names, aliases and table qualification. For joined tables, use alias.column.'};
 if(/syntax error|incomplete input|unrecognized token|near .*syntax/i.test(text))return {kind:'SQL syntax',tip:'Check commas, quotes, parentheses and clause order: SELECT, FROM/JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT.'};
 if(/misuse of aggregate|group by/i.test(text))return {kind:'Aggregation',tip:'Use WHERE before aggregation and HAVING to filter grouped metrics. Include the requested grain in GROUP BY.'};
 if(/constraint failed|unique constraint|foreign key/i.test(text))return {kind:'Constraint',tip:'Check uniqueness, required values and referenced keys. Try inspecting the affected rows first.'};
 if(/too (many|large)|out of memory|limit|database or disk is full/i.test(text))return {kind:'Lab limit',tip:'Use fewer columns or rows, smaller intermediate tables and an explicit LIMIT. Every run starts from a fresh database.'};
 if(/no such function/i.test(text))return {kind:'SQL dialect',tip:'This editor uses SQLite; functions from PostgreSQL, MySQL or SQL Server may have different names.'};
 return {kind:'Query error',tip:'Review the first failing statement. Run a smaller SELECT to inspect actual columns and values before combining clauses.'};
}
onmessage=async({data})=>{
 try{
  let SQL=await ready,sql=String(data.sql||'');validateSQL(sql);
  const practice=data.practice===true&&!data.caseId;
  let custom=data.custom;
  const seed=data.drill===true&&practice&&Number.isInteger(data.randomSeed)&&data.randomSeed>0&&data.randomSeed<=2147483647?data.randomSeed:null;
  if(custom&&(data.solution||data.caseId||practice||data.sandbox!==true))throw Error('Custom datasets are allowed only in the ungraded SQL Playground.');
  let result=execute(SQL,sql,0,data.caseId,practice,custom,seed);
  let report={...result,values:result.values.slice(0,150).map(displayRow),rowCount:result.values.length};
  if(data.solution){
   const expected=execute(SQL,data.solution,0,data.caseId,practice,null,seed),match=same(result,expected,data.ordered);
   const hidden=match&&same(execute(SQL,sql,1,data.caseId,practice),execute(SQL,data.solution,1,data.caseId,practice),data.ordered);
   const edge=hidden&&(!practice||same(execute(SQL,sql,2,null,true),execute(SQL,data.solution,2,null,true),data.ordered));
   report.grade=!!(match&&hidden&&edge);
   report.fixtureCount=practice?3:2;
   report.feedback=report.grade?(practice?'Correct on all three data sets, including edge cases!':'Correct on both data sets!'):!match?'Output differs from the expected result. Check requested columns, rows, duplicates and ordering.':!hidden?'Matches the visible data, but not the alternate fixture. Check hard-coded values, joins and edge cases.':'Matches the visible and alternate data, but fails an edge-case fixture. Review missing values, ties, duplicates, zeroes and date or price boundaries.';
   if(data.showExpected&&!match){
    report.expectedPreview={columns:expected.columns,firstRows:expected.values.slice(0,8).map(displayRow)};
    report.visibleDiff=visibleDiff(result,expected,data.ordered);
   }
   report.expectedCount=expected.values.length;report.expectedColumns=expected.columns.length;
  }
  postMessage(report)
 }catch(e){let error=e.message||String(e);postMessage({error,errorInfo:classifyError(error)})}
};
