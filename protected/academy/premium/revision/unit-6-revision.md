# SQL Academy • Unit 6: Build structured queries in layers

**Focus:** Use nested queries, existence tests, set operations and CTEs to express advanced questions cleanly.

**Suggested study time:** 200 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 6-1 • Scalar and table subqueries

### Outcomes
- Use a SELECT inside another SELECT
- Compare against an aggregate
- Understand a subquery result shape

**Prerequisite:** 5-4

### Keyword walkthrough
- **Scalar subquery:** produces a single value
- **AVG:** averages non-NULL salaries
- **WHERE >:** compares each employee against benchmark
- **ORDER BY:** ranks qualifying rows

### Key concepts
- **Choose intermediate shape:** The average order line price is a single scalar; a list of order IDs is a one-column table; a summary of order counts per customer is a multi-column derived table. Match the SQL operator to the shape.
- **Logical reading:** Read the nested query as producing a value or relation for the outer query. A noncorrelated subquery is independent of an outer row. Optimizers may compute it differently, but its contract is unchanged.
- **Check cardinality:** A scalar subquery should deliberately return at most one row. A single aggregate without GROUP BY returns one row even with no source rows, although its value may be null.

### Worked business question
Find employees paid above the overall company average.

```sql
SELECT employee_id,name,salary FROM employees WHERE salary>(SELECT AVG(salary) FROM employees) ORDER BY salary DESC,employee_id;
```

The subquery returns one scalar company-wide average; each employee comparison uses that benchmark.

### Alternative approach

```sql
SELECT e.employee_id,e.name,e.salary FROM employees e CROSS JOIN (SELECT AVG(salary) AS company_avg FROM employees) a WHERE e.salary>a.company_avg ORDER BY e.salary DESC,e.employee_id;
```

A one-row aggregate derived table provides the same benchmark. A cross join is safe here because the ungrouped aggregate always produces one row.

### Common mistake and fix
- Mistake: Using = (SELECT many distinct values ...).
- Fix: Use IN for membership or a scalar aggregate if a single value is intended.

### Edge cases
- If all salaries are NULL, AVG returns NULL and no salary comparison is true.
- SQLite may silently choose the first scalar-subquery row; other engines raise a cardinality error.

### Quick revision
- Check the nested result shape first.
- Treat empty results and ties intentionally.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Scalar subqueries take the first row if multiple; ensure a single-row contract explicitly.
- **postgresql:** Scalar subqueries with multiple rows raise error.
- **mysql:** Scalar subqueries with multiple rows raise error.
- **sqlserver:** Scalar subqueries must return a single value.

### Retrieval check
Try without looking: Which operator compares a field against a multi-row list of allowed IDs?

A. = scalar subquery
B. IN (subquery)
C. ROUND(subquery)
D. AS (subquery)

Answer: B. IN performs membership testing against a compatible one-column set.

## 6-2 • Correlated subqueries and EXISTS

### Outcomes
- Compare against a local group benchmark
- Find existence without duplicating rows
- Understand NOT EXISTS and NULL

**Prerequisite:** 6-1

### Keyword walkthrough
- **NOT EXISTS:** tests absence of a qualifying match
- **SELECT 1:** value is irrelevant for existence
- **Correlated key:** links to outer customer
- **AND status:** defines an eligible order

### Key concepts
- **Outer and inner roles:** A correlated subquery refers to a column from an outer row. EXISTS asks whether at least one related record qualifies; it need not return the matching row values. This is useful for yes/no eligibility.
- **Read logically:** For each outer customer, ask whether a completed order with matching customer_id exists. The optimizer may use a semi-join instead of literal repeated evaluation. EXISTS returns true if any matching row exists.
- **Anti-match:** NOT EXISTS checks absence. Unlike NOT IN on nullable subquery results, it does not produce unknown solely because a subquery row has a null identifier. Be deliberate about null outer keys.

### Worked business question
Find customers who have never made a completed order.

```sql
SELECT c.customer_id,c.name FROM customers c WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer_id=c.customer_id AND o.status='completed') ORDER BY c.customer_id;
```

The outer customer grain is preserved; no grouping or DISTINCT is needed. Pending and cancelled orders do not disqualify a customer.

### Alternative approach

```sql
SELECT c.customer_id,c.name FROM customers c LEFT JOIN orders o ON o.customer_id=c.customer_id AND o.status='completed' WHERE o.order_id IS NULL ORDER BY c.customer_id;
```

Use a left anti-join and keep unmatched rows. The checked order ID is a non-null primary key. Avoid NOT IN when its subquery can contain NULL.

### Common mistake and fix
- Mistake: Using NOT IN without checking NULL in the subquery.
- Fix: Use NOT EXISTS with an explicit correlated key and business eligibility.

### Edge cases
- EXISTS returns true even if the selected inner expression itself is NULL.
- A nullable outer identifier may be treated as no match; define expected behavior.

### Quick revision
- Use existence for yes/no, not row retrieval.
- Include the correct correlation key.

### Dialect notes (reference only outside SQLite)
- **sqlite:** EXISTS and NOT EXISTS supported; CREATE INDEX may improve lookup.
- **postgresql:** EXISTS may be planned as semi/anti joins.
- **mysql:** EXISTS supported; optimizer may transform correlated subqueries.
- **sqlserver:** EXISTS supported; selecting 1 communicates that row contents are irrelevant.

### Retrieval check
Try without looking: A customer has three matching qualifying orders. An EXISTS predicate returns how many copies of that customer?

A. 3
B. 0
C. 1
D. Depends on selected subquery columns

Answer: C. EXISTS is just a boolean filter on each outer row.

## 6-3 • UNION, UNION ALL, INTERSECT and EXCEPT

### Outcomes
- Combine result sets vertically
- Preserve duplicates only when intended
- Align column meaning and position

**Prerequisite:** 6-2

### Keyword walkthrough
- **INTERSECT:** returns distinct rows in both sets
- **IS NOT NULL:** excludes missing customer IDs
- **SELECT:** aligns each set’s output schema
- **ORDER BY:** sorts final set

### Key concepts
- **Align definitions:** Set operations align columns by position, not column name. Before combining order dates and payment dates, define common event_date and event_type columns and use compatible types.
- **Choose duplicate behavior:** UNION deduplicates identical output tuples; UNION ALL preserves them. If the data represents events, duplicate-looking rows may be legitimate. INTERSECT keeps common tuples and EXCEPT keeps tuples on the left not present on the right.
- **Sort at the end:** ORDER BY of the entire compound result belongs after all arms. If each input needs a top-N selection, isolate its sorting and limiting in a subquery first.

### Worked business question
Find customer IDs appearing in both orders and activity events.

```sql
SELECT customer_id FROM orders WHERE customer_id IS NOT NULL INTERSECT SELECT customer_id FROM events WHERE customer_id IS NOT NULL ORDER BY customer_id;
```

INTERSECT produces unique matching customer ID tuples, useful for checking overlap rather than frequency.

### Alternative approach

```sql
SELECT DISTINCT o.customer_id FROM orders o WHERE o.customer_id IS NOT NULL AND EXISTS(SELECT 1 FROM events e WHERE e.customer_id=o.customer_id) ORDER BY o.customer_id;
```

EXISTS finds IDs present in both tables; DISTINCT removes repeated order IDs at customer grain. This avoids relying on set-operator availability.

### Common mistake and fix
- Mistake: Combining unrelated columns because both arms have the same number of fields.
- Fix: Match field meaning, order and data type. Include a source discriminator for event streams.

### Edge cases
- UNION ALL retains duplicate rows.
- For set comparisons, duplicate NULL tuples can be treated as equal even though ordinary equality is unknown.

### Quick revision
- Align business column meanings.
- Choose duplicate behavior explicitly.

### Dialect notes (reference only outside SQLite)
- **sqlite:** UNION/ALL, INTERSECT, EXCEPT supported; INTERSECT ALL unavailable.
- **postgresql:** Set operators support ALL variants where documented.
- **mysql:** UNION supported; INTERSECT/EXCEPT require modern MySQL versions.
- **sqlserver:** UNION/ALL, INTERSECT, EXCEPT supported; INTERSECT/EXCEPT deduplicate.

### Retrieval check
Try without looking: Two separate event logs contain identical-looking valid events. Which operation preserves both rows?

A. UNION
B. INTERSECT
C. UNION ALL
D. EXCEPT

Answer: C. UNION ALL concatenates results without deduplication.

## 6-4 • Common table expressions (CTEs)

### Outcomes
- Name intermediate stages with WITH
- Chain multiple CTEs
- Combine filtering and aggregation in layers

**Prerequisite:** 6-3

### Keyword walkthrough
- **WITH:** introduces named query steps
- **COUNT:** measures eligible order rows per buyer
- **AVG(n):** averages group counts
- **CROSS JOIN:** attaches single benchmark row

### Key concepts
- **Name each grain:** A CTE is a named query expression scoped to one statement. For a buyer dashboard, create eligible_orders (order grain), customer_totals (customer grain), and final mapping. Use names describing meaning, not cte1.
- **Dependency flow:** A later CTE can refer to prior CTEs. Execute each layer separately during development; verify counts and sums before proceeding. A CTE is not inherently a stored table nor guaranteed materialized.
- **Avoid repeated logic:** Centralize eligibility so all downstream metrics use the same filter. If two reports need different populations, name them separately rather than silently reusing an incompatible CTE.

### Worked business question
Calculate each customer’s completed order count and compare to average buyer orders.

```sql
WITH eligible AS (SELECT customer_id,order_id FROM orders WHERE status='completed'), buyer_counts AS (SELECT customer_id,COUNT(*) AS n FROM eligible GROUP BY customer_id), benchmark AS (SELECT AVG(n) AS mean_n FROM buyer_counts) SELECT b.customer_id,b.n,ROUND(k.mean_n,2) AS buyer_avg FROM buyer_counts b CROSS JOIN benchmark k ORDER BY b.n DESC,b.customer_id;
```

The benchmark is at one-row grain and CROSS JOIN is intentional. Nonbuyers are excluded from the buyer mean by the metric definition.

### Alternative approach

```sql
WITH buyer_counts AS (SELECT customer_id,COUNT(*) AS n FROM orders WHERE status='completed' GROUP BY customer_id) SELECT customer_id,n,ROUND(AVG(n) OVER(),2) AS buyer_avg FROM buyer_counts ORDER BY n DESC,customer_id;
```

One grouped query produces buyer counts; a global window average attaches the same benchmark to every group, without a separate cross join.

### Common mistake and fix
- Mistake: Assuming that a CTE is a persistent or automatically indexed temporary table.
- Fix: Treat it as a query-scoped relation; use actual temporary/materialized tables when required and measured.

### Edge cases
- Recursive CTEs require termination conditions and may have engine-specific limits.
- An aggregate CTE can be a single row with NULLs when eligibility is empty.

### Quick revision
- Name every layer by purpose.
- Validate intermediate counts before the final result.

### Dialect notes (reference only outside SQLite)
- **sqlite:** WITH and WITH RECURSIVE supported; materialization behavior varies.
- **postgresql:** WITH supports optional MATERIALIZED or NOT MATERIALIZED for some CTEs.
- **mysql:** WITH supported in modern MySQL; optimizer may merge/materialize.
- **sqlserver:** WITH supported; statement before it often needs semicolon termination.

### Retrieval check
Try without looking: A CTE named buyer_counts groups completed orders by customer_id. What is its output grain?

A. One row per order
B. One row per item
C. One row per buying customer ID
D. One row per date

Answer: C. The GROUP BY key determines the summary grain.

## Unit glossary

- **Scalar subquery:** Nested query intended to return one value.
- **Derived table:** Subquery in FROM producing a relation with named columns.
- **Correlation:** Reference from an inner query to an outer query field.
- **Anti-join:** Returning outer entities with no qualifying match.
- **Set operator:** Combines two compatible query result sets.
- **Bag semantics:** Result may contain duplicate rows, unlike a mathematical set.
- **CTE:** Common table expression, named query-scoped relational result.
- **Intermediate grain:** Entity represented by each row at one layer.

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
