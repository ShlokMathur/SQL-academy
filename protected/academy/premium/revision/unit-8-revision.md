# SQL Academy • Unit 8: Create and change data safely

**Focus:** Design database tables, enforce data integrity, change records safely, use transactions and create reusable views.

**Suggested study time:** 235 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 8-1 • CREATE TABLE, data types and constraints

### Outcomes
- Create a table with a specific purpose
- Choose data types and constraints
- Understand how primary and foreign keys protect relationships

**Prerequisite:** 7-4

### Keyword walkthrough
- **CREATE TEMP TABLE:** creates session-local table
- **PRIMARY KEY:** guarantees unique identifier
- **NOT NULL:** prohibits missing field
- **CHECK:** restricts legal values
- **INSERT:** adds rows

### Key concepts
- **Design the contract:** An inventory record needs a stable SKU, item description and nonnegative quantity. Define the key, nullability, types and range. Use constraints to reject invalid writes rather than rely on report cleanup.
- **SQLite teaching caveat:** SQLite has flexible type affinity in ordinary tables. NOT NULL and CHECK enforce the specific declared condition but do not imply strict typing in every case. Newer STRICT tables restrict supported type declarations.
- **Test positive and negative paths:** Create an isolated temporary table, insert one valid row, and reason about invalid rows. For a real migration, test failure behavior and keep schema changes version-controlled.

### Worked business question
Design and populate a temporary training table for stock reservations.

```sql
CREATE TEMP TABLE lab_reservations(id INTEGER PRIMARY KEY, sku TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), status TEXT NOT NULL CHECK(status IN ('held','released'))); INSERT INTO lab_reservations VALUES(1,'N-1',2,'held'),(2,'N-1',1,'released'); SELECT * FROM lab_reservations ORDER BY id;
```

Key, mandatory fields and value checks document the storage contract; multiple reservations can refer to one SKU but have unique IDs.

### Alternative approach

```sql
CREATE TEMP TABLE lab_reservations(id INTEGER PRIMARY KEY, sku TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), status TEXT NOT NULL CHECK(status IN ('held','released'))); INSERT INTO lab_reservations(id,sku,qty,status) SELECT 1,'N-1',2,'held' UNION ALL SELECT 2,'N-1',1,'released'; SELECT id,sku,qty,status FROM lab_reservations ORDER BY id;
```

Supply INSERT column names and build the two candidate rows as a SELECT. The same primary key, required fields and checks still govern inserts.

### Common mistake and fix
- Mistake: Assuming CHECK(qty>0) alone prevents NULL quantities.
- Fix: Use NOT NULL alongside CHECK for required data; CHECK generally passes unknown predicates.

### Edge cases
- A composite key cannot be represented by a single arbitrary label without ensuring uniqueness.
- A default applies when a field is omitted, not necessarily when explicit NULL is supplied.

### Quick revision
- Identify keys, required fields and allowed ranges.
- Test invalid writes in isolated tables.

### Dialect notes (reference only outside SQLite)
- **sqlite:** CREATE TEMP TABLE and CHECK supported; use explicit NOT NULL for robust requirements.
- **postgresql:** CREATE TEMP TABLE supported; strong column types and constraints.
- **mysql:** CREATE TEMPORARY TABLE supported; CHECK enforcement depends on version.
- **sqlserver:** Use #local temporary tables; CHECK and NOT NULL supported.

### Retrieval check
Try without looking: To require a strictly positive quantity and reject NULL, which constraints are needed?

A. CHECK(qty>0) only
B. NOT NULL and CHECK(qty>0)
C. DEFAULT 0 only
D. PRIMARY KEY on another field

Answer: B. NOT NULL rejects unknown quantities and CHECK rejects out-of-range known values.

## 8-2 • INSERT, UPDATE and DELETE

### Outcomes
- Insert, modify and delete records
- Use precise WHERE filters
- Preview mutation targets and verify results

**Prerequisite:** 8-1

### Keyword walkthrough
- **INSERT INTO:** adds records
- **UPDATE:** targets a table
- **SET qty=qty+2:** computes new field value
- **WHERE:** restricts changed rows
- **SELECT:** confirms resulting state

### Key concepts
- **Plan the change:** Write a SELECT using the exact UPDATE or DELETE predicate and confirm the target ID set and row count. Use stable identifiers, not names. Check whether the update should set an absolute amount or increment an existing quantity.
- **Write and verify:** INSERT adds rows; UPDATE changes qualifying rows; DELETE removes them. After applying a modification in a safe database, query the intended records and verify unaffected records remain correct.
- **Transaction boundary:** For production changes, use an explicit transaction where supported and an authorized change process. Teach against temporary tables or snapshots; never run unreviewed examples against live data.

### Worked business question
Add one inventory row and make a targeted quantity adjustment in a temporary table.

```sql
CREATE TEMP TABLE lab_bins(bin_id INTEGER PRIMARY KEY,qty INTEGER NOT NULL CHECK(qty>=0)); INSERT INTO lab_bins VALUES(1,10),(2,4); UPDATE lab_bins SET qty=qty+2 WHERE bin_id=2; SELECT bin_id,qty FROM lab_bins ORDER BY bin_id;
```

Only bin 2 changes from 4 to 6. Bin 1 remains 10; this is an intentional check that the predicate is specific.

### Alternative approach

```sql
CREATE TEMP TABLE lab_bins(bin_id INTEGER PRIMARY KEY,qty INTEGER NOT NULL CHECK(qty>=0)); INSERT INTO lab_bins VALUES(1,10),(2,4); UPDATE lab_bins SET qty=(SELECT b.qty+2 FROM lab_bins b WHERE b.bin_id=lab_bins.bin_id) WHERE bin_id=2; SELECT bin_id,qty FROM lab_bins ORDER BY bin_id;
```

An update expression may come from a scalar lookup. This lookup finds the current quantity by a unique bin key and adds two. Retain WHERE so the database touches only intended rows; the simple original arithmetic is preferable here.

### Common mistake and fix
- Mistake: Omitting WHERE in UPDATE/DELETE when changing a single record.
- Fix: Preview the exact predicate using SELECT and confirm expected affected rows before changing data.

### Edge cases
- NULL = a selected key is not true.
- Affected-row semantics can differ when assigning the same value.

### Quick revision
- Preview predicate and expected count.
- Verify targeted and untouched rows.

### Dialect notes (reference only outside SQLite)
- **sqlite:** INSERT, UPDATE, DELETE standard; changes() reports recent modified rows.
- **postgresql:** RETURNING can inspect changed rows; transaction review still important.
- **mysql:** Affected-row semantics depend on client settings; explicit transactions with InnoDB.
- **sqlserver:** OUTPUT can return affected data; @@ROWCOUNT reports rows affected by prior statement.

### Retrieval check
Try without looking: Before running DELETE WHERE customer_id=7, which check is most appropriate?

A. SELECT with identical WHERE predicate
B. SELECT every unrelated table
C. DROP the table
D. Delete all rows first

Answer: A. Inspect exactly the rows the deletion intends to target.

## 8-3 • Transactions, COMMIT, ROLLBACK and ACID

### Outcomes
- Describe what a transaction guarantees
- Use BEGIN, COMMIT, ROLLBACK
- Practice all-or-nothing modifications

**Prerequisite:** 8-2

### Keyword walkthrough
- **BEGIN:** starts transaction
- **UPDATE:** changes stock amounts
- **COMMIT:** preserves successful changes
- **CHECK:** rejects negative quantities
- **SELECT:** verifies balances

### Key concepts
- **Business atomicity:** A stock transfer debits one bin and credits another. If only one succeeds, inventory totals become inconsistent. Enclose both changes in a transaction so either both are committed or neither is durable.
- **Isolation and consistency:** ACID refers to atomicity, consistency, isolation and durability. Constraints assist consistency. Concurrency and isolation levels determine visibility of other transactions; a transaction alone does not guarantee every business invariant.
- **Save or undo:** BEGIN opens a transaction on engines where supported. COMMIT makes changes durable; ROLLBACK reverses pending changes. Validate both paths with a before/after query in a disposable database.

### Worked business question
Transfer three units between bins and commit, then inspect total conservation.

```sql
CREATE TEMP TABLE lab_transfer(bin INTEGER PRIMARY KEY,qty INTEGER NOT NULL CHECK(qty>=0)); INSERT INTO lab_transfer VALUES(1,10),(2,2); BEGIN; UPDATE lab_transfer SET qty=qty-3 WHERE bin=1; UPDATE lab_transfer SET qty=qty+3 WHERE bin=2; COMMIT; SELECT bin,qty FROM lab_transfer ORDER BY bin;
```

The committed quantities become 7 and 5. Their total remains 12; transactions prevent committing only half the transfer.

### Alternative approach

```sql
CREATE TEMP TABLE lab_transfer(bin INTEGER PRIMARY KEY,qty INTEGER NOT NULL CHECK(qty>=0)); INSERT INTO lab_transfer VALUES(1,10),(2,2); BEGIN; UPDATE lab_transfer SET qty=qty+CASE bin WHEN 1 THEN -3 WHEN 2 THEN 3 ELSE 0 END WHERE bin IN (1,2); COMMIT; SELECT bin,qty FROM lab_transfer ORDER BY bin;
```

The transfer is one conditional UPDATE inside a transaction rather than two statements. The total quantity and constraints remain the same; the transaction still defines the unit of work.

### Common mistake and fix
- Mistake: Assuming COMMIT can be undone with a later ROLLBACK.
- Fix: Rollback only pending changes in the current transaction; committed changes need an authorized compensating operation or recovery.

### Edge cases
- A failed statement does not always roll back the entire transaction; handle errors explicitly.
- Autocommit behavior and transactional DDL differ by engine.

### Quick revision
- Group dependent writes.
- Test failure and recovery paths.

### Dialect notes (reference only outside SQLite)
- **sqlite:** BEGIN/COMMIT/ROLLBACK supported; one writer at a time.
- **postgresql:** BEGIN/COMMIT/ROLLBACK; failed transaction often needs rollback before further commands.
- **mysql:** START TRANSACTION and COMMIT/ROLLBACK with transaction-capable storage; many DDL statements implicitly commit.
- **sqlserver:** BEGIN TRANSACTION/COMMIT/ROLLBACK; XACT_STATE informs error handling.

### Retrieval check
Try without looking: A debit and credit belong to one transfer. What is the main reason to put them in one transaction?

A. Always improves query speed
B. Allows either half to commit independently
C. Keeps related changes atomic
D. Removes need for constraints

Answer: C. Atomicity avoids partial transfer outcomes.

## 8-4 • Views, ALTER TABLE and database safety

### Outcomes
- Create views for reusable results
- Understand schema changes versus row changes
- Explain why parameters, permissions and backups matter

**Prerequisite:** 8-3

### Keyword walkthrough
- **CREATE TEMP VIEW:** defines a named session-local query
- **AS SELECT:** stores query definition
- **GROUP BY:** aggregates view rows at customer grain
- **COUNT:** returns eligible record count

### Key concepts
- **View as an interface:** A view defines a named query, often hiding implementation details or exposing only approved fields. An ordinary view generally executes its definition when queried and is not an independent copy of the results.
- **Schema evolution:** Adding a column can be safer than replacing an existing one, but every migration needs compatibility checks. Avoid SELECT * in stable reporting interfaces; consumers may rely on exact field names and types.
- **Deployment discipline:** Version schema changes, rehearse migrations on a copy, document expected consumer changes, verify backups and rollback. In training, isolate modifications in temporary objects.

### Worked business question
Create a temporary view of completed-order reporting fields and query it.

```sql
CREATE TEMP VIEW lab_completed_orders AS SELECT order_id,customer_id,order_date FROM orders WHERE status='completed'; SELECT customer_id,COUNT(*) AS orders FROM lab_completed_orders GROUP BY customer_id ORDER BY customer_id;
```

The view centralizes one eligibility definition. Consumers can aggregate it without duplicating the status filter.

### Alternative approach

```sql
WITH lab_completed_orders AS (SELECT order_id,customer_id,order_date FROM orders WHERE status='completed') SELECT customer_id,COUNT(*) AS orders FROM lab_completed_orders GROUP BY customer_id ORDER BY customer_id;
```

A CTE offers the same query result without creating a reusable view object. A view is useful when several queries need the same definition.

### Common mistake and fix
- Mistake: Assuming a normal view stores a frozen snapshot.
- Fix: Recognize view definitions run against underlying data; use a documented materialized or snapshot process when needed.

### Edge cases
- Updatability of views is engine-dependent.
- Changing underlying columns or types may break dependent queries.

### Quick revision
- Expose explicit stable columns.
- Verify dependencies and rollback before schema changes.

### Dialect notes (reference only outside SQLite)
- **sqlite:** CREATE TEMP VIEW available; ALTER support is narrower than some engines.
- **postgresql:** CREATE VIEW and materialized views are distinct; ALTER TABLE capabilities broad.
- **mysql:** CREATE VIEW supported; temporary views generally unavailable.
- **sqlserver:** CREATE VIEW supported; indexed views are specialized materialized structures.

### Retrieval check
Try without looking: What does an ordinary non-materialized view generally store?

A. A separate copy of every row
B. A query definition
C. Only an index
D. A user password

Answer: B. Ordinary views describe how to query underlying data.

## Unit glossary

- **Constraint:** Database rule that restricts allowable stored values.
- **Type affinity:** SQLite preference for storing values in a declared type class.
- **DML:** Statements that insert, update or delete data.
- **Affected row:** Record matched or changed by a modification, according to engine reporting rules.
- **Atomicity:** A transaction completes all its intended changes or none of them.
- **Isolation:** Rules governing how simultaneous transactions observe one another.
- **View:** Named query providing a reusable relational interface.
- **Migration:** Versioned modification to database schema or data contract.

## Independent practice
- Reproduce two examples without opening the notes.
- Solve a related graded lab without hints; then revisit one previously incorrect answer.
- Explain why both approaches produce the same business result and where their assumptions differ.
- Attempt the unit test in Academy.

## Official documentation

- [SQLite built-in date/time functions](https://www.sqlite.org/lang_datefunc.html)
- [SQLite SELECT statement](https://www.sqlite.org/lang_select.html)
- [PostgreSQL date/time functions](https://www.postgresql.org/docs/current/functions-datetime.html)
- [PostgreSQL SELECT](https://www.postgresql.org/docs/current/sql-select.html)
- [MySQL date/time functions](https://dev.mysql.com/doc/refman/8.4/en/date-and-time-functions.html)
- [MySQL SELECT](https://dev.mysql.com/doc/refman/8.4/en/select.html)
- [SQL Server DATEDIFF](https://learn.microsoft.com/en-us/sql/t-sql/functions/datediff-transact-sql)
- [SQL Server SELECT / ORDER BY](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-order-by-clause-transact-sql)

For cross-engine translations, see dialect-guide.md. All non-SQLite examples are guidance until verified in their respective engine.
