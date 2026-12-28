# SQL Academy • Unit 9: Design, indexes and performance

**Focus:** Design maintainable relational schemas, detect data grain problems, understand indexes and inspect query plans. Learn to write correct queries before optimizing them.

**Suggested study time:** 255 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 9-1 • Schema design: entities, relationships and grain

### Outcomes
- Identify entities and keys
- Recognize one-to-many and many-to-many relationships
- Validate the grain of a report before joining tables

**Prerequisite:** 8-4

### Keyword walkthrough
- **LEFT JOIN:** preserves the customer population
- **ON:** follows order and item keys
- **COUNT DISTINCT product_id:** counts unique non-NULL products
- **GROUP BY:** restores customer grain

### Key concepts
- **Start with business events:** A customer exists independently from orders, and an order can contain multiple product lines. Identify business identifiers, relationships, lifecycle and permitted absence. Draw the ER diagram before selecting fields.
- **Document grain:** For analytics, one order line may be the fact grain, with order, customer, product and calendar dimensions. Store historical unit price on the line, because price in the catalogue can change later.
- **Validate a report:** A customer rollup may include customers with zero orders. Join aggregated orders to customer dimension or use LEFT JOIN with grouped counts; do not accidentally interpret individual lines as orders.

### Worked business question
Compute unique product IDs purchased in completed orders per customer.

```sql
SELECT c.customer_id,COUNT(DISTINCT i.product_id) AS purchased_variety FROM customers c LEFT JOIN orders o ON o.customer_id=c.customer_id AND o.status='completed' LEFT JOIN order_items i ON i.order_id=o.order_id GROUP BY c.customer_id ORDER BY c.customer_id;
```

The output grain is one customer. Each count measures distinct product variety, not order count or line count.

### Alternative approach

```sql
SELECT c.customer_id,(SELECT COUNT(DISTINCT i.product_id) FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.customer_id=c.customer_id AND o.status='completed') AS purchased_variety FROM customers c ORDER BY c.customer_id;
```

Count distinct products in a correlated subquery rather than two outer joins. Both retain customers with no eligible products and produce zero variety.

### Common mistake and fix
- Mistake: Mixing attributes that represent different business events in one table without specifying grain.
- Fix: Split entities/events or document deliberate denormalization and uniqueness constraints.

### Edge cases
- Order lines may repeat the same product; distinct product count is deliberate.
- Customer with no completed orders contributes zero.

### Quick revision
- Define fact grain and historical attributes.
- Reconcile entity-level counts.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SQLite supports relational tables and foreign keys; enable enforcement and document logical keys.
- **postgresql:** Use typed schemas and constraints.
- **mysql:** InnoDB supports relational foreign keys; document historical facts.
- **sqlserver:** Use schemas, keys and constraints for modeled entities and facts.

### Retrieval check
Try without looking: Historical order revenue should generally use which price?

A. Current catalogue list price
B. Historical unit price on the order line
C. Average of customer ages
D. Random price

Answer: B. The order-line transaction preserves the price at the time of sale.

## 9-2 • Normalization and practical denormalization

### Outcomes
- Explain the purpose of first, second and third normal forms
- Spot update, insert and delete anomalies
- Decide when denormalization has a justified tradeoff

**Prerequisite:** 9-1

### Keyword walkthrough
- **JOIN ON:** matches product IDs
- **unit_price:** historical price at transaction
- **price:** present catalogue price
- **ROUND:** formats their difference

### Key concepts
- **Update anomaly:** If a product name is stored independently on every order line, renaming it may require many updates. Normalized product tables centralize the current label. This reduces inconsistency, insertion and deletion anomalies.
- **Functional dependency:** If product_id determines current name and category, storing them on each order line is redundant for a current catalogue report. Historical transaction price is different: it depends on purchase context and must preserve the event.
- **Reporting model:** Denormalization can intentionally improve query convenience or performance by flattening dimensions or storing snapshots. Document refresh rules, ownership and reconciliation so redundant data does not silently drift.

### Worked business question
Compare historical unit price to current list price on individual order lines.

```sql
SELECT i.order_id,i.product_id,i.unit_price,p.price AS current_price,ROUND(p.price-i.unit_price,2) AS difference FROM order_items i JOIN products p ON p.product_id=i.product_id ORDER BY i.order_id,i.product_id;
```

Separate measures expose price changes without modifying history. A difference is not automatically an error.

### Alternative approach

```sql
WITH catalog AS (SELECT product_id,price FROM products) SELECT i.order_id,i.product_id,i.unit_price,c.price AS current_price,ROUND(c.price-i.unit_price,2) AS difference FROM order_items i JOIN catalog c USING(product_id) ORDER BY i.order_id,i.product_id;
```

Use JOIN USING for matching product IDs and a named catalog projection. The current price is still separate from each stored historical unit price.

### Common mistake and fix
- Mistake: Treating every duplicated attribute as a flaw and deleting historical transaction values.
- Fix: Distinguish redundant current entity descriptions from intentional point-in-time facts.

### Edge cases
- Product names may be historically required in invoices; snapshot policy may retain them deliberately.
- Denormalized reports need a documented refresh and truth source.

### Quick revision
- Explain which values depend on each key.
- Preserve legitimate historical evidence.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Normalized relational designs and JOIN supported.
- **postgresql:** Foreign keys and materialized reporting views available.
- **mysql:** Normalized schemas and denormalized read models supported; maintain through ETL/application logic.
- **sqlserver:** Normalized schemas and warehouse star/snowflake models widely supported.

### Retrieval check
Try without looking: Why should a historical transaction unit_price not be replaced by current product price?

A. It has a different grain and reflects the sale-time amount
B. Current price can never change
C. Historical price is always NULL
D. A JOIN cannot compare numbers

Answer: A. Historical transaction facts must remain correct when catalogue attributes evolve.

## 9-3 • Indexes and EXPLAIN QUERY PLAN

### Outcomes
- Understand the purpose and cost of indexes
- Use composite index ordering
- Read common EXPLAIN QUERY PLAN signals

**Prerequisite:** 9-2

### Keyword walkthrough
- **CREATE INDEX:** builds auxiliary search structure
- **EXPLAIN QUERY PLAN:** describes SQLite’s chosen access plan
- **customer_id:** equality predicate
- **order_date:** range predicate and ordering

### Key concepts
- **Index mental model:** An index stores a keyed access path, useful when a query selects a small subset or needs an ordered traversal. It consumes storage and adds maintenance work to writes. More indexes do not automatically improve every query.
- **Composite order:** An index on (customer_id,order_date) often helps equality on customer_id and a range on order_date. Index usefulness depends on predicates, ordering, statistics and data distribution.
- **Observe plan:** SQLite EXPLAIN QUERY PLAN presents a high-level plan. Inspect scan/search and temporary sorting indicators. A small teaching dataset may use a scan even with an index; do not make fabricated speedup claims from plan appearance.

### Worked business question
Compare the plan for a customer and date range after adding a suitable index to the disposable database.

```sql
CREATE INDEX lab_orders_customer_date ON orders(customer_id,order_date); EXPLAIN QUERY PLAN SELECT order_id,order_date FROM orders WHERE customer_id=1 AND order_date>='2026-01-01' AND order_date<'2026-03-01' ORDER BY order_date;
```

The query plan is informational and may vary across engines or data distributions. The index is created only in the lab instance.

### Alternative approach

```sql
CREATE INDEX lab_orders_date_customer ON orders(order_date,customer_id); EXPLAIN QUERY PLAN SELECT order_id,order_date FROM orders WHERE customer_id=1 AND order_date>='2026-01-01' AND order_date<'2026-03-01' ORDER BY order_date;
```

Reverse the composite index column order and inspect the plan. Unlike the original, this places the date range first. Plan text may differ; the underlying ordered result must remain identical. Never assert one plan is faster without benchmark evidence.

### Common mistake and fix
- Mistake: Judging performance solely by whether a plan uses an index.
- Fix: Measure actual elapsed work under representative data and validate result correctness.

### Edge cases
- A scan may be cheaper for tiny tables or broad predicates.
- Index writes and disk/storage costs can outweigh read benefits in write-heavy workloads.

### Quick revision
- Match index to filter/order needs.
- Measure representative performance and write overhead.

### Dialect notes (reference only outside SQLite)
- **sqlite:** EXPLAIN QUERY PLAN gives high-level detail; actual wording is unstable across versions.
- **postgresql:** EXPLAIN and EXPLAIN ANALYZE; ANALYZE executes the query.
- **mysql:** EXPLAIN and version-dependent EXPLAIN ANALYZE.
- **sqlserver:** Estimated/actual execution plans and SET STATISTICS IO/TIME are common.

### Retrieval check
Try without looking: An index on (customer_id,order_date) is often useful for which predicate?

A. customer_id = X and date range
B. SUM unrelated text only
C. Randomly changing every table
D. No query can use it

Answer: A. The leading equality key followed by the range key fits the composite access path.

## 9-4 • Query optimization without changing results

### Outcomes
- Recognize search-friendly predicates
- Avoid accidental multiplicative joins
- Measure and validate performance changes

**Prerequisite:** 9-3

### Keyword walkthrough
- **WHERE date>=start:** includes beginning
- **AND date<end:** excludes next month
- **ORDER BY:** stable result ordering
- **Range predicate:** can align with a date index

### Key concepts
- **Define a reference query:** Correctness comes before performance. Write a straightforward query that is easy to audit. Document population, columns, order and duplicates so a rewritten query can be compared.
- **Make filters index-friendly:** A range predicate on order_date can be more index-friendly than wrapping order_date in a function. Instead of extracting the month in WHERE, compare a fixed date interval. Avoid applying transformations to an indexed field unless an appropriate expression index exists.
- **Verify equivalence:** Compare row counts and symmetric differences (or row multiplicities when duplicates matter), including date boundaries and nulls. Measure performance after correctness is established on representative data.

### Worked business question
Return March order records through an explicit range suitable for a date index.

```sql
SELECT order_id,customer_id,order_date FROM orders WHERE order_date>='2026-03-01' AND order_date<'2026-04-01' ORDER BY order_date,order_id;
```

The half-open range preserves all March calendar dates on the ISO-format seed; date extraction is not needed on the filter column.

### Alternative approach

```sql
SELECT order_id,customer_id,order_date FROM orders WHERE SUBSTR(order_date,1,7)='2026-03' ORDER BY order_date,order_id;
```

For canonical YYYY-MM-DD dates, this matches the range predicate. Wrapping an indexed column in SUBSTR may make a normal index less useful; this is why the original half-open range is normally preferable.

### Common mistake and fix
- Mistake: Assuming a faster query is better even when counts or returned duplicates changed.
- Fix: Compare exact result semantics, then measure performance.

### Edge cases
- A function-based filter may require an expression index to be efficient.
- CTEs, joins and subqueries are not inherently faster or slower; examine execution strategy.

### Quick revision
- Compare old and new outputs before speed.
- Measure on realistic data.

### Dialect notes (reference only outside SQLite)
- **sqlite:** ISO TEXT date ranges are useful when format is consistent; expression indexes exist.
- **postgresql:** Typed date ranges and expression indexes possible; EXPLAIN ANALYZE measures execution.
- **mysql:** Date ranges favor indexed columns; generated column/function indexes depend on version.
- **sqlserver:** Sargable filters and computed-column indexes where applicable.

### Retrieval check
Try without looking: Which change is most important before accepting an optimized rewrite?

A. It has fewer letters
B. It uses a CTE
C. It returns equivalent business results
D. It looks more advanced

Answer: C. Optimization must not silently change metric semantics.

## Unit glossary

- **ER diagram:** Entity-relationship diagram describing entities and cardinality.
- **Fact grain:** Lowest business event represented by one fact row.
- **Normalization:** Organizing relations to reduce dependency-related anomalies.
- **Functional dependency:** Value(s) of one attribute set determine another attribute.
- **Selectivity:** Proportion of rows matched by a predicate; fewer matches typically means higher selectivity.
- **Query plan:** Database engine’s chosen strategy for executing a query.
- **Sargable predicate:** Search argument that can permit efficient indexed access.
- **Semantic equivalence:** Two queries return the same intended result, including duplicates and null treatment.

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
