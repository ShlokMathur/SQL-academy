# SQL Academy • Unit 5: Join tables without breaking metrics

**Focus:** Navigate relational data, include unmatched entities and prevent accidental duplication.

**Suggested study time:** 200 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 5-1 • Relationships and INNER JOIN

### Outcomes
- Identify primary and foreign keys
- Match rows using ON
- Predict one-to-many result grain

**Prerequisite:** 4-4

### Keyword walkthrough
- **INNER JOIN:** retains matching pairs
- **ON:** defines the join key
- **Table aliases:** clarify source columns
- **WHERE:** applies the business-status filter

### Key concepts
- **Match records deliberately:** A store wants order ID and customer location. The fact is orders and the dimension is customers. Order ID remains the row key if customer_id matches at most one parent. Do not use same-named but unrelated fields.
- **Logical execution:** FROM begins with the order source, JOIN ON identifies matching customer rows, WHERE optionally filters joined rows, and SELECT chooses labels. INNER JOIN retains only matched pairs.
- **Sanity check:** Count source orders, matched orders and unique order IDs. If joined count increases, investigate duplicate dimension keys; if count decreases, investigate missing customers.

### Worked business question
Attach city to each completed order for geographic reporting.

```sql
SELECT o.order_id,o.order_date,c.city FROM orders o INNER JOIN customers c ON c.customer_id=o.customer_id WHERE o.status='completed' ORDER BY o.order_id;
```

A valid many-to-one match retains order grain; unmatched or null customer identifiers disappear, which is an explicit choice here.

### Alternative approach

```sql
SELECT o.order_id,o.order_date,c.city FROM orders o,customers c WHERE c.customer_id=o.customer_id AND o.status='completed' ORDER BY o.order_id;
```

An implicit inner join plus key predicate returns the same matches. Prefer explicit JOIN syntax because forgetting the key predicate causes a Cartesian product.

### Common mistake and fix
- Mistake: Using JOIN without an ON condition or joining unrelated IDs.
- Fix: Identify both key columns and prove the expected relationship before choosing INNER JOIN.

### Edge cases
- Multiple matching dimension rows multiply fact rows.
- NULL identifiers do not match under ordinary equals.

### Quick revision
- Draw keys and cardinality.
- Reconcile distinct IDs before and after the join.

### Dialect notes (reference only outside SQLite)
- **sqlite:** INNER JOIN ... ON supported; aliases qualify names.
- **postgresql:** Same syntax; use declared keys and analyze EXPLAIN output.
- **mysql:** Same syntax; avoid NATURAL JOIN because schema changes alter join keys.
- **sqlserver:** Same syntax; qualify ambiguous columns with table aliases.

### Retrieval check
Try without looking: An order references a customer that does not exist in customers. What happens under INNER JOIN?

A. Included with blank city
B. Excluded from the result
C. Duplicated
D. Raises an error universally

Answer: B. An inner join requires a matching pair.

## 5-2 • LEFT JOIN and missing matches

### Outcomes
- Include unmatched customers
- Preserve optional relationships
- Choose ON versus WHERE correctly

**Prerequisite:** 5-1

### Keyword walkthrough
- **LEFT JOIN:** preserves unmatched customers
- **ON:** limits matching eligible orders
- **COUNT(o.order_id):** counts only non-NULL matched IDs
- **GROUP BY:** restores one row per customer

### Key concepts
- **Choose the anchor:** If the business requests every customer, including nonbuyers, customers belongs on the left. Use LEFT JOIN to preserve each left row, filling right attributes with NULL when no match exists.
- **Predicate placement:** A filter on the right table in WHERE can drop unmatched rows. When matching only completed orders while preserving all customers, put status=completed in ON.
- **Count correctly:** COUNT(*) includes one synthetic unmatched joined row. COUNT(o.order_id) counts only matched orders because unmatched right IDs are null. Aggregate at customer grain.

### Worked business question
Show completed order counts for every customer, including zero.

```sql
SELECT c.customer_id,c.name,COUNT(o.order_id) AS completed_orders FROM customers c LEFT JOIN orders o ON o.customer_id=c.customer_id AND o.status='completed' GROUP BY c.customer_id,c.name ORDER BY c.customer_id;
```

Status in ON limits matching orders without filtering customers away. COUNT uses the nullable right-side identifier.

### Alternative approach

```sql
SELECT c.customer_id,c.name,(SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.customer_id AND o.status='completed') AS completed_orders FROM customers c ORDER BY c.customer_id;
```

A correlated scalar count returns zero when no eligible orders match. This keeps all customers without having to count a nullable joined key.

### Common mistake and fix
- Mistake: WHERE o.status=completed after the left join when zero-order customers are required.
- Fix: Move right-side match conditions into ON; use WHERE for intended left-population filters.

### Edge cases
- A matched row can have a null attribute; use non-null right key to test unmatched status.
- Multiple matches remain multiple rows before aggregation.

### Quick revision
- Anchor the required population.
- Count matching right IDs, not synthetic rows.

### Dialect notes (reference only outside SQLite)
- **sqlite:** LEFT JOIN standard; RIGHT/FULL supported only in newer versions, so use LEFT for portability.
- **postgresql:** LEFT, RIGHT and FULL joins supported.
- **mysql:** LEFT/RIGHT joins supported; FULL OUTER typically emulated with UNION patterns.
- **sqlserver:** LEFT/RIGHT/FULL joins supported; ON versus WHERE still matters.

### Retrieval check
Try without looking: Which preserves all customers while counting completed orders?

A. INNER JOIN orders
B. LEFT JOIN then WHERE order status completed
C. LEFT JOIN with completed condition in ON
D. CROSS JOIN orders

Answer: C. The match condition belongs in ON so unmatched customers are retained.

## 5-3 • Self joins and multi-table joins

### Outcomes
- Join a table to itself
- Follow a chain of keys
- Explain many-to-many output

**Prerequisite:** 5-2

### Keyword walkthrough
- **Self join:** joins a table to itself using aliases
- **LEFT JOIN:** retains employees with no manager
- **ON employee_id=manager_id:** follows one relationship level
- **Second LEFT JOIN:** follows the manager’s relationship

### Key concepts
- **Name the roles:** An employee and their manager are rows in the same table. Give aliases e and m so the hierarchy is legible. The key path e.manager_id=m.employee_id gives the manager for each employee.
- **Multi-hop relationships:** For commerce, order_items links orders and products. Add dimensions one relationship at a time; each join should preserve or intentionally change the current row grain.
- **Hierarchy caveat:** A self-join resolves one fixed relationship level, not arbitrary-depth hierarchy. For indirect managers use a recursive CTE with cycle protection and depth rules.

### Worked business question
List employee, immediate manager, and manager’s manager.

```sql
SELECT e.employee_id,e.name AS employee,m.name AS manager,g.name AS managers_manager FROM employees e LEFT JOIN employees m ON m.employee_id=e.manager_id LEFT JOIN employees g ON g.employee_id=m.manager_id ORDER BY e.employee_id;
```

LEFT JOIN preserves executives with no manager and employees whose manager lacks a parent.

### Alternative approach

```sql
SELECT e.employee_id,e.name AS employee,(SELECT m.name FROM employees m WHERE m.employee_id=e.manager_id) AS manager,(SELECT g.name FROM employees m JOIN employees g ON g.employee_id=m.manager_id WHERE m.employee_id=e.manager_id) AS managers_manager FROM employees e ORDER BY e.employee_id;
```

Each scalar lookup returns at most one manager because employee_id is unique. Missing managers become NULL without removing the employee.

### Common mistake and fix
- Mistake: Reusing the same alias for different employee roles.
- Fix: Give each role its own alias and qualify all fields.

### Edge cases
- Cycles in an organizational hierarchy are data quality errors; fixed-depth joins can reveal but not prevent them.
- A missing manager ID may be legitimate for top-level staff.

### Quick revision
- Assign separate aliases by business role.
- Check the hierarchy at each hop.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Self-join aliases supported; recursive WITH available for variable depth.
- **postgresql:** Self-joins standard; WITH RECURSIVE supports hierarchy.
- **mysql:** Standard aliases and recursive CTE in modern MySQL.
- **sqlserver:** Self-join standard; recursive CTE uses WITH without RECURSIVE.

### Retrieval check
Try without looking: To retain top-level employees with no manager, which join is appropriate?

A. INNER JOIN to manager
B. LEFT JOIN to manager
C. CROSS JOIN manager
D. UNION manager

Answer: B. The left join preserves employees with missing parent relationships.

## 5-4 • Joining without double counting

### Outcomes
- Spot fanout
- Aggregate before joining
- Use reconciliation tests

**Prerequisite:** 5-3

### Keyword walkthrough
- **WITH:** defines named intermediate queries
- **GROUP BY order_id:** aggregates each child relation to order grain
- **LEFT JOIN:** retains every order
- **COALESCE:** applies explicit zero-fill rule

### Key concepts
- **Spot the multiplication:** One order with 3 product lines and 2 payment attempts becomes 6 rows when both children are joined on order_id. Summing each child measure after this join multiplies totals.
- **Aggregate each grain:** Build line totals at order grain and successful payment totals independently at order grain, then join the one-row-per-order summaries to orders. This preserves the parent measure grain.
- **Reconciliation:** Compare gross revenue from order_items alone to the joined gross total. Separately compare payment revenue against payments alone. Then inspect differences rather than assuming cash equals the order total.

### Worked business question
Show gross line value and successful payment total for each order without fan-out.

```sql
WITH line_totals AS (SELECT order_id,SUM(quantity*unit_price) AS gross FROM order_items GROUP BY order_id), paid AS (SELECT order_id,SUM(amount) AS collected FROM payments WHERE status='success' GROUP BY order_id) SELECT o.order_id,COALESCE(l.gross,0) AS gross,COALESCE(p.collected,0) AS collected FROM orders o LEFT JOIN line_totals l ON l.order_id=o.order_id LEFT JOIN paid p ON p.order_id=o.order_id ORDER BY o.order_id;
```

Each child CTE contributes at most one row per order. Gross and collected metrics remain separately interpretable.

### Alternative approach

```sql
SELECT o.order_id,COALESCE((SELECT SUM(quantity*unit_price) FROM order_items i WHERE i.order_id=o.order_id),0) AS gross,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.order_id=o.order_id AND p.status='success'),0) AS collected FROM orders o ORDER BY o.order_id;
```

Aggregate each child relation independently in a scalar subquery. This prevents multiplying line items by payment attempts. Compare indexing and query plans on real volumes.

### Common mistake and fix
- Mistake: SUM(DISTINCT amount) to remove join multiplication.
- Fix: Preaggregate child measures by the correct key. Legitimate equal amounts should both be counted.

### Edge cases
- Two equal-valued line items are distinct economic events.
- Payment attempts can include both failed and successful records; eligibility matters.

### Quick revision
- Measure source grain and target grain.
- Reconcile each measure independently.

### Dialect notes (reference only outside SQLite)
- **sqlite:** CTEs or subqueries supported; use GROUP BY before joining.
- **postgresql:** Same pattern; optimizer decisions about CTE inlining do not change grain.
- **mysql:** CTEs in modern MySQL; derived tables also work.
- **sqlserver:** CTEs or derived tables; aggregation still required.

### Retrieval check
Try without looking: An order has 4 lines and 3 payments. Joining both raw child tables gives how many matched rows for that order?

A. 7
B. 4
C. 3
D. 12

Answer: D. A matching pair is generated for every line-payment combination.

## Unit glossary

- **Fact:** Table representing measurable events at a documented grain.
- **Dimension:** Table describing entities or categories associated with facts.
- **Anchor table:** Population every output entity should be drawn from.
- **Null extension:** Filling unmatched right-side columns with NULL in outer joins.
- **Self-join:** Joining a table to another logical instance of itself.
- **Join path:** Sequence of key relationships connecting data entities.
- **Fan-out:** Multiplication of source rows due to one-to-many or many-to-many joins.
- **Preaggregation:** Summarizing child records to the intended key before joining.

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
