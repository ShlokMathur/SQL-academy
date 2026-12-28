# SQL Academy • Unit 1: Database foundations & first queries

**Focus:** Understand how real businesses store information. Learn tables, records, keys, data types, and read data with your first SELECT statements.

**Suggested study time:** 225 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 1-1 • What is a database?

### Outcomes
- Explain data, database and DBMS in everyday language
- Identify tables, columns and rows
- Read and inspect real records

**Prerequisite:** No SQL experience required.

### Keyword walkthrough
- **SELECT:** chooses fields
- **FROM:** source table
- **ORDER BY:** orders by unique identifier
- **LIMIT:** takes at most five rows

### Key concepts
- **Start with the decision:** A store manager says “find inactive customers.” Ask what inactivity means: no event, no order, or no *completed* order in a specified interval? The answer determines which entity to read and which grain to count. Write the decision and metric before SQL.
- **Data flow:** A checkout application writes an order record when a shopper attempts to buy. The database persists that record. An analyst sends a SELECT query and receives a separate result table; this is not an edit to the source. Application logs and payment attempts describe different events.
- **Read and confirm:** Read FROM first to identify the source, then SELECT to see which fields are returned. The result has one row per qualifying source row unless a join or aggregation changes the grain. Inspect a few IDs and compare them against the business glossary.

### Worked business question
Which records would operations use to investigate an order, without exposing customer names?

```sql
SELECT order_id,customer_id,order_date,status FROM orders ORDER BY order_id LIMIT 5;
```

This is a five-row inspection of orders, not a count of buyers. The customer identifier can link to a different table if authorized. A stable ORDER BY makes the sample repeatable.

### Alternative approach

```sql
SELECT o.order_id,o.customer_id,o.order_date,o.status FROM orders o WHERE o.order_id IN (SELECT order_id FROM orders ORDER BY order_id LIMIT 5) ORDER BY o.order_id;
```

Select the five smallest IDs in an inner query, then fetch their fields. This works because order_id is unique; on nonunique keys the inner list could select more rows than intended.

### Common mistake and fix
- Mistake: Treating every database row as one customer.
- Fix: Identify the table grain; an order may repeat the customer identifier, whereas customers has one row per customer.

### Edge cases
- An order can be cancelled and still exist; do not equate all orders with revenue.
- A source may be empty, in which case SELECT can validly return only column headers.

### Quick revision
- Say the decision, table, and grain before selecting columns.
- Distinguish source data from query output.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SQLite: a local database engine; our browser executes it against fictional records.
- **postgresql:** PostgreSQL: client/server database with schemas, roles and stronger static types.
- **mysql:** MySQL: client/server database; schemas are often referred to as databases.
- **sqlserver:** SQL Server: client/server database; T-SQL extends standard SQL.

### Retrieval check
Try without looking: A table contains 10 order attempts by 6 distinct shoppers. What does a SELECT of all rows from that table return?

A. 10 orders
B. 6 customers
C. 16 combined records
D. One summary

Answer: A. The source grain is one row per order attempt. A query without aggregation retains that grain.

## 1-2 • Schema, data types and NULL

### Outcomes
- Read a table schema
- Distinguish numeric, text and date data
- Understand missing values without confusing them with zero

**Prerequisite:** 1-1

### Keyword walkthrough
- **TYPEOF:** inspects a value’s storage class in SQLite
- **CASE WHEN:** tests a condition and chooses a result
- **IS NULL:** checks unknown or missing values
- **AS:** names an output field

### Key concepts
- **Read the schema as a contract:** A schema defines allowed columns, intended types, default values, and constraints. Treat a declared numeric type as a hint in SQLite but inspect actual values when quality matters. In a production model, validate types before loading to a reporting table.
- **NULL is a marker, not a value:** An unknown city cannot be compared as though it were the string “NULL”. Likewise an unrecorded quantity is not zero. Store legitimate zero and unknown separately. For percentages, distinguish missing observations from actual non-events.
- **Inspect before converting:** Check schema metadata and use CAST only after establishing sensible conversions. A careless cast in SQLite may return an apparently legitimate 0 even when the input is not valid numeric text.

### Worked business question
Audit customer location coverage without silently inventing a location.

```sql
SELECT customer_id,city,typeof(city) AS storage_type, CASE WHEN city IS NULL THEN 1 ELSE 0 END AS location_missing FROM customers ORDER BY customer_id;
```

typeof() reveals SQLite storage class for each value. The explicit missing flag supports an operational data quality review.

### Alternative approach

```sql
WITH inspected AS (SELECT customer_id,city,typeof(city) AS storage_type FROM customers) SELECT customer_id,city,storage_type,storage_type='null' AS location_missing FROM inspected ORDER BY customer_id;
```

Separate the storage inspection into a named result. SQLite compares typeof(city) to the string 'null' and returns 1 or 0. Do not use that SQLite-specific function in other engines.

### Common mistake and fix
- Mistake: Filtering unknown city with city = NULL.
- Fix: Use city IS NULL; equality with NULL evaluates to unknown, not true.

### Edge cases
- Empty text and a string containing spaces are non-null; define whether they count as missing.
- Dates stored as ISO text sort correctly only if format and timezone conventions are consistent.

### Quick revision
- Use IS NULL for missingness.
- Inspect source type and business meaning before conversion.

### Dialect notes (reference only outside SQLite)
- **sqlite:** PRAGMA table_info(customers); typeof() returns a storage class.
- **postgresql:** Use information_schema.columns and pg_typeof(expression); strict typed columns.
- **mysql:** Use INFORMATION_SCHEMA.COLUMNS or DESCRIBE customers; coercion depends on SQL mode.
- **sqlserver:** Use INFORMATION_SCHEMA.COLUMNS or sys.columns; TRY_CONVERT can safely detect invalid conversions.

### Retrieval check
Try without looking: Which expression selects rows with an unknown city?

A. city = NULL
B. city IN (NULL)
C. city IS NULL
D. city = 'NULL'

Answer: C. IS NULL is the explicit missing-value predicate.

## 1-3 • Primary keys, foreign keys and relationships

### Outcomes
- Identify unique identifiers
- Recognize one-to-many relationships
- Distinguish identifiers from descriptions

**Prerequisite:** 1-2

### Keyword walkthrough
- **COUNT(*):** counts all rows in a group
- **GROUP BY:** forms one group per key
- **HAVING:** filters groups after counting
- **ORDER BY:** returns stable group order

### Key concepts
- **Identifiers versus labels:** A customer called Priya may not be unique; the customer_id is the entity identifier. A stable identifier survives a name change. A foreign key should refer to a valid parent key unless the relationship permits missing or delayed records.
- **Relationship map:** customers (one) → orders (many) → order_items (many). Products also connect to order_items. Joining orders directly to payments creates a different relationship from joining to items. Draw this diagram before computing totals.
- **Validate source contracts:** In a real model, declare primary keys and foreign keys. In the bundled teaching data not all logical links are declared constraints; an analyst must still detect orphan records. A uniqueness check uses GROUP BY and HAVING COUNT(*) > 1, which later units explain.

### Worked business question
Inspect which customer IDs have multiple order records before a customer-to-order join.

```sql
SELECT customer_id,COUNT(*) AS order_rows FROM orders GROUP BY customer_id HAVING COUNT(*)>1 ORDER BY customer_id;
```

Each result row summarizes one buyer identifier with more than one order. The repeated values do not violate the orders primary key because order_id, not customer_id, identifies each order.

### Alternative approach

```sql
SELECT customer_id,order_rows FROM (SELECT customer_id,COUNT(*) AS order_rows FROM orders GROUP BY customer_id) AS per_customer WHERE order_rows>1 ORDER BY customer_id;
```

Aggregate once in an inner query and filter its output. This illustrates why WHERE before aggregation can’t test a group count.

### Common mistake and fix
- Mistake: Joining on customer names because they look readable.
- Fix: Use the verified key and match types; names are attributes, not guaranteed identifiers.

### Edge cases
- A customer may have zero orders; that does not violate a relationship.
- A missing or orphan foreign key must be handled or reported, not silently repaired by an inner join.

### Quick revision
- Draw parent-to-child arrows before joining.
- Check unique identifiers and orphan references.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Declare REFERENCES and enable/enforce foreign keys per connection with PRAGMA foreign_keys=ON.
- **postgresql:** Primary key is unique and non-null; references are enforced unless constraints are intentionally deferred.
- **mysql:** Use InnoDB for enforcing declared foreign keys; referenced columns must satisfy engine rules.
- **sqlserver:** PRIMARY KEY and FOREIGN KEY constraints enforce identities and references; constraints can be disabled and need auditing.

### Retrieval check
Try without looking: A customer has two orders with distinct order IDs. Is that a violation of a customer-to-orders relationship?

A. Yes, every order needs a new customer ID
B. No, a one-to-many relationship permits it
C. Yes, names must differ
D. Only if order values are equal

Answer: B. One customer may legitimately reference multiple child order records.

## 1-4 • SELECT, FROM, aliases and DISTINCT

### Outcomes
- Choose exact output columns
- Rename output with aliases
- Remove duplicate combinations with DISTINCT

**Prerequisite:** 1-3

### Keyword walkthrough
- **DISTINCT:** removes duplicate result combinations
- **SUBSTR:** extracts the month prefix from ISO dates
- **AS:** labels the month
- **ORDER BY:** sorts by month and status

### Key concepts
- **Projection:** Choose only fields requested by stakeholders. Output aliases provide readable names without changing source storage. Avoid ambiguous aliases, especially when an existing column has the same name.
- **DISTINCT behavior:** SQL generally returns a bag of rows. DISTINCT deduplicates the entire SELECT tuple, not only the first column. SELECT DISTINCT city, name can return several rows for one city.
- **Execution model:** FROM identifies candidate records. SELECT computes the output tuple. DISTINCT removes duplicates in that tuple. ORDER BY runs conceptually after projection; ORDER BY is required to guarantee order.

### Worked business question
What are the unique status and month combinations for reporting?

```sql
SELECT DISTINCT status,substr(order_date,1,7) AS month FROM orders ORDER BY month,status;
```

The same status can appear once per month. The unique unit of this output is the pair, not the status alone.

### Alternative approach

```sql
SELECT status,substr(order_date,1,7) AS month FROM orders GROUP BY status,substr(order_date,1,7) ORDER BY month,status;
```

Grouping by exactly the two displayed expressions gives the same distinct combinations. Use DISTINCT when merely removing duplicates; GROUP BY becomes useful when adding aggregates.

### Common mistake and fix
- Mistake: Using DISTINCT to hide bad joins.
- Fix: Fix the underlying join grain. Use DISTINCT only when unique projected combinations are the requested business result.

### Edge cases
- Duplicate null tuples collapse under DISTINCT even though NULL = NULL is not true.
- SELECT * changes output if columns are added; explicit columns make reports more stable.

### Quick revision
- Use readable aliases and stable output fields.
- State the uniqueness requirement in words before DISTINCT.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SELECT DISTINCT applies to entire projected row; column aliases use AS.
- **postgresql:** Same semantics; DISTINCT ON is PostgreSQL-specific, not standard.
- **mysql:** SELECT DISTINCT supported; alias quoting may depend on SQL mode.
- **sqlserver:** SELECT DISTINCT supported; use SELECT TOP with ORDER BY for limited sorted output.

### Retrieval check
Try without looking: What does SELECT DISTINCT city,status FROM a joined result remove?

A. Repeated cities only
B. Repeated statuses only
C. Duplicate city-status pairs
D. Any records containing NULL

Answer: C. DISTINCT operates across both selected columns together.

## Unit glossary

- **DBMS:** Software managing stored data and database access.
- **Grain:** The entity or event represented by a single row.
- **Schema:** Structure and rules defining a relation.
- **NULL:** Marker for unknown, missing, or inapplicable information.
- **Primary key:** Field or field combination uniquely identifying a row.
- **Cardinality:** Number of allowable matches on each side of a relationship.
- **Projection:** Choosing which attributes to output.
- **Distinct tuple:** Combination of output values that appears once after deduplication.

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
