/* Small fictional shop database. The judge uses the same schemas and two independent fixtures. */
const TABLES={
 customers:'customer_id INTEGER PRIMARY KEY,name TEXT,city TEXT,signup_date TEXT',
 products:'product_id INTEGER PRIMARY KEY,name TEXT,category TEXT,price REAL',
 orders:'order_id INTEGER PRIMARY KEY,customer_id INTEGER,order_date TEXT,status TEXT',
 order_items:'order_id INTEGER,product_id INTEGER,quantity INTEGER,unit_price REAL',
 employees:'employee_id INTEGER PRIMARY KEY,name TEXT,department TEXT,salary REAL,manager_id INTEGER,hire_date TEXT',
 events:'event_id INTEGER PRIMARY KEY,customer_id INTEGER,event_date TEXT,event_type TEXT',
 payments:'payment_id INTEGER PRIMARY KEY,order_id INTEGER,amount REAL,paid_date TEXT,status TEXT'
};
const DOCUMENTATION={
 customers:'One row per customer. city may be NULL.',
 products:'One row per catalogue product. price is the current list price.',
 orders:'One row per order. status: completed, pending, cancelled.',
 order_items:'One row per product line in an order. unit_price is the historical transaction price, not the current catalogue price.',
 employees:'One row per employee. manager_id references another employee and can be NULL.',
 events:'One row per customer event. event_type: app_open, product_view, add_to_cart, purchase.',
 payments:'One row per payment attempt. status: success, failed. An order can have multiple attempts.'
};
function seedData(variant=0){
 const customers=[[1,'Aarav','Delhi','2026-01-01'],[2,'Diya','Mumbai','2026-01-02'],[3,'Kabir','Bangalore','2026-01-05'],[4,'Meera','Delhi','2026-01-07'],[5,'Riya','Pune','2026-01-12'],[6,'Ishaan','Mumbai','2026-01-20'],[7,'Anaya','Bangalore','2026-02-01'],[8,'Vihaan',null,'2026-02-04'],[9,'Sana','Chennai','2026-02-11'],[10,'Dev','Delhi','2026-03-01']];
 const products=[[1,'Notebook','Stationery',120],[2,'SQL Handbook','Books',550],[3,'Headphones','Electronics',1600],[4,'Keyboard','Electronics',2200],[5,'T-shirt','Clothing',650],[6,'Coffee','Grocery',450],[7,'Water Bottle','Home',300],[8,'Desk Lamp','Home',950],[9,'Mouse','Electronics',800],[10,'Backpack','Clothing',1500]];
 const orders=[[101,1,'2026-01-03','completed'],[102,2,'2026-01-03','completed'],[103,1,'2026-01-05','completed'],[104,3,'2026-01-09','pending'],[105,4,'2026-01-15','cancelled'],[106,2,'2026-01-18','completed'],[107,5,'2026-01-19','completed'],[108,3,'2026-01-20','completed'],[109,6,'2026-01-25','completed'],[110,1,'2026-02-02','completed'],[111,7,'2026-02-04','completed'],[112,8,'2026-02-06','pending'],[113,2,'2026-02-08','completed'],[114,5,'2026-02-11','completed'],[115,9,'2026-02-14','cancelled'],[116,7,'2026-02-14','completed'],[117,6,'2026-02-19','completed'],[118,3,'2026-03-01','completed'],[119,1,'2026-03-06','completed'],[120,9,'2026-03-07','pending']];
 const employees=[[1,'Nisha','Management',120000,null,'2020-01-01'],[2,'Rohan','Sales',85000,1,'2021-04-15'],[3,'Tara','Engineering',95000,1,'2021-03-01'],[4,'Maya','Sales',55000,2,'2023-01-10'],[5,'Ali','Engineering',75000,3,'2022-02-01'],[6,'Sam','Sales',55000,2,'2024-05-05'],[7,'Ira','Engineering',75000,3,'2023-06-15'],[8,'Kunal','Finance',65000,1,'2022-03-10'],[9,'Priya','Finance',55000,8,'2024-01-12'],[10,'Neel','Operations',45000,1,'2024-03-01']];
 const order_items=[],payments=[],events=[];
 orders.forEach((o,i)=>{let p=products[(i+variant)%(products.length-1)],q=1+i%3;order_items.push([o[0],p[0],q,p[3]-(i%2?20:0)]);if(i%2===0){let p2=products[(i+3+variant)%(products.length-1)];order_items.push([o[0],p2[0],1,p2[3]])}let total=order_items.filter(x=>x[0]===o[0]).reduce((s,x)=>s+x[2]*x[3],0);if(o[3]==='completed'){if(i%4===0)payments.push([payments.length+1,o[0],total,o[2],'failed']);payments.push([payments.length+1,o[0],total,o[2],'success'])}else if(i%2===0)payments.push([payments.length+1,o[0],total,o[2],'failed'])});
 customers.forEach((c,i)=>{let d=new Date(c[3]+'T00:00:00Z'),steps=['app_open','product_view','add_to_cart','purchase'];for(let j=0;j<4-(i%3);j++){let a=new Date(d);a.setUTCDate(a.getUTCDate()+j+(i%2));events.push([events.length+1,c[0],a.toISOString().slice(0,10),steps[j]])}if(i%2===0){for(let j=2;j<=5;j++){let a=new Date(d);a.setUTCDate(a.getUTCDate()+j);events.push([events.length+1,c[0],a.toISOString().slice(0,10),'app_open'])}}});
 if(variant){customers[0][2]='Pune';customers[2][2]='Delhi';products[2][3]=1750;orders[4][3]='completed';employees[4][3]=79000;customers.push([11,'Mihir','Delhi','2026-02-12']);orders.push([121,11,'2026-02-13','completed']);order_items.push([121,2,2,500]);payments.push([payments.length+1,121,1000,'2026-02-13','success']);events.push([events.length+1,11,'2026-02-13','app_open']);}
 return {customers,products,orders,order_items,employees,events,payments};
}
function seedDatabase(db,variant=0){
 db.run('PRAGMA foreign_keys=ON;');
 const data=seedData(variant);
 for(const [table,schema] of Object.entries(TABLES)){
  db.run('CREATE TABLE '+table+' ('+schema+');');
  const values=data[table], stmt=db.prepare('INSERT INTO '+table+' VALUES ('+values[0].map(()=>'?').join(',')+')');
  try{for(const row of values)stmt.run(row)}finally{stmt.free()}
 }
}
