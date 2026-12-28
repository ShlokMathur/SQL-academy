/* Adversarial practice fixtures. The ordinary Academy dataset remains untouched. */
function seedPracticeDatabase(db,variant=0){
 seedDatabase(db,variant===0?0:1);
 if(variant!==2)return;
 db.run(`
 INSERT INTO customers VALUES(12,'Mira',NULL,'2026-01-10'),(13,'Mehul','Delhi','2026-02-01'),(14,'Una','Kolkata','2026-03-20');
 INSERT INTO products VALUES(11,'Zero Sample','Grocery',0),(12,'Bundle','Books',500),(13,'Budget Gadget','Electronics',700),(14,'Price Twin','Electronics',1750);
 INSERT INTO orders VALUES(122,12,'2026-01-01','completed'),(123,13,'2026-02-07','completed'),(124,13,'2026-02-07','completed'),(125,13,'2026-02-08','cancelled'),(126,999,'2026-02-09','pending'),(127,12,'2026-01-10','completed');
 INSERT INTO order_items VALUES(122,12,2,500),(123,12,1,500),(123,12,2,450),(124,13,0,700),(125,12,1,-10),(126,11,1,0);
 INSERT INTO payments VALUES(1001,123,500,'2026-02-07','failed'),(1002,123,500,'2026-02-08','success'),(1003,123,200,'2026-02-08','success'),(1004,9999,50,'2026-02-09','failed'),(1005,124,0,'2026-02-14','success'),(1006,122,1000,'2026-01-02','success');
 INSERT INTO employees VALUES(11,'Tied','Engineering',75000,3,'2026-01-01'),(12,'Lead','Sales',55000,2,'2025-12-01'),(13,'New','Operations',45000,NULL,'2026-12-01');
 INSERT INTO events VALUES(1001,12,'2026-01-09','purchase'),(1002,12,'2026-01-10','app_open'),(1003,12,'2026-01-10','app_open'),(1004,12,'2026-01-10','product_view'),(1005,12,'2026-01-11','add_to_cart'),(1006,12,'2026-01-12','purchase'),(1007,13,'2026-02-03','app_open'),(1008,13,'2026-02-05','app_open'),(1009,13,'2026-02-06','product_view'),(1010,13,'2026-02-07','purchase');
 `);
}
