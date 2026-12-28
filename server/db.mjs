import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
export function openDatabase(path,migrations){
 mkdirSync(dirname(path),{recursive:true});
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS portable_migrations (name TEXT PRIMARY KEY)');
 const applied=db.prepare('SELECT name FROM portable_migrations WHERE name=?');
 for(const name of readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort()){
  if(applied.get(name))continue;
  db.exec('BEGIN IMMEDIATE');
  try{db.exec(readFileSync(join(migrations,name),'utf8'));db.prepare('INSERT INTO portable_migrations(name) VALUES (?)').run(name);db.exec('COMMIT')}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 const prepare=sql=>({bind(...args){
  const execute=mode=>{const s=db.prepare(sql);if(mode==='first')return s.get(...args)||null;if(mode==='all')return {results:s.all(...args)};const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}};
  return {first:async(column)=>{const r=execute('first');return column&&r?r[column]:r},all:async()=>execute('all'),run:async()=>execute('run'),_run:()=>execute('run')}
 }});
 return {prepare,async batch(statements){db.exec('BEGIN IMMEDIATE');try{const values=statements.map(s=>s._run());db.exec('COMMIT');return values}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close(),check:()=>db.prepare('SELECT 1 AS ok').get().ok===1};
}
