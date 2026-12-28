# SQL Academy • Unit 4: Summarize millions of rows

**Focus:** Turn raw transactional data into reliable metrics, one group at a time.

**Suggested study time:** 200 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 4-1 • COUNT, SUM, AVG, MIN and MAX

### Outcomes
- Distinguish row counts from non-null counts
- Calculate totals, averages and extremes
- Understand a single aggregate output

**Prerequisite:** 3-4

### Keyword walkthrough
- **COUNT(*):** counts rows
- **COUNT(column):** excludes NULL
- **COUNT(DISTINCT column):** counts unique non-NULL values
- **Subtract:** derives missing rows from total minus known

### Key concepts
- **Different kinds of counts:** COUNT(*) counts rows, COUNT(column) counts non-null values, and COUNT(DISTINCT column) counts unique non-null values. An average uses the non-null observations, not all records. Define the grain before choosing.
- **Summarize intentionally:** SUM adds non-null values. MIN and MAX find extremes. AVG computes arithmetic mean; it is not necessarily the average of subgroup averages. A weighted mean needs an explicit numerator and denominator.
- **No records:** Aggregate query with no GROUP BY returns one row, typically COUNT=0 and other aggregates NULL if no non-null inputs. Grouped query may return no groups.

### Worked business question
Audit overall customer count and location completeness.

```sql
SELECT COUNT(*) AS customers,COUNT(city) AS known_location,COUNT(*)-COUNT(city) AS missing_location,COUNT(DISTINCT city) AS represented_cities FROM customers;
```

These counts have different denominators. The difference isolates null locations rather than implying that every city is unique.

### Alternative approach

```sql
SELECT COUNT(*) AS customers,COUNT(CASE WHEN city IS NOT NULL THEN 1 END) AS known_location,COUNT(CASE WHEN city IS NULL THEN 1 END) AS missing_location,(SELECT COUNT(*) FROM (SELECT city FROM customers WHERE city IS NOT NULL GROUP BY city)) AS represented_cities FROM customers;
```

Conditional COUNT counts non-NULL marker values. Distinct cities can be counted as grouped rows after excluding NULL. Both methods return zero counts for an empty table.

### Common mistake and fix
- Mistake: Using COUNT(city) as the total customer count.
- Fix: Use COUNT(*) for total customer records; report coverage separately.

### Edge cases
- AVG excludes NULL, which can bias results if missingness is systematic.
- SUM of an empty set is NULL, not automatically zero.

### Quick revision
- Always label the population counted.
- Reconcile COUNT(*) with non-null and distinct counts.

### Dialect notes (reference only outside SQLite)
- **sqlite:** COUNT, SUM, AVG, MIN/MAX standard; total() is SQLite-specific.
- **postgresql:** Same standard aggregates, with static return-type rules.
- **mysql:** Same aggregates; numeric coercion may depend on input type.
- **sqlserver:** COUNT returns int and COUNT_BIG bigint; SUM/AVG return types depend on arguments.

### Retrieval check
Try without looking: There are 5 rows, 2 have city NULL. What is COUNT(city)?

A. 5
B. 2
C. 3
D. 0

Answer: C. COUNT(column) skips NULL values.

## 4-2 • GROUP BY: totals by category

### Outcomes
- Choose group grain
- Produce multiple summary rows
- Recognize the risk of bare columns

**Prerequisite:** 4-1

### Keyword walkthrough
- **GROUP BY:** creates a department group
- **SUM:** adds known values
- **AVG:** divides by known count
- **COUNT(*):** includes every employee
- **ROUND:** formats displayed totals

### Key concepts
- **Choose dimensions:** A department dashboard needs headcount per department. GROUP BY department means one result row per distinct department value. Adding hire year creates one row per department-year, a different grain.
- **Logical flow:** FROM reads rows, WHERE filters eligibility, GROUP BY creates groups, and SELECT evaluates aggregates per group. ORDER BY sorts the completed groups. Non-aggregated selected fields should be included in the grouping keys.
- **Reconcile:** Sum grouped counts and compare to the overall count with the same filters. If groups involve joining tables, first verify source cardinality to avoid duplicate entities.

### Worked business question
Summarize employee counts and salary totals per department.

```sql
SELECT department,COUNT(*) AS headcount,ROUND(SUM(salary),2) AS total_salary,ROUND(AVG(salary),2) AS avg_salary FROM employees GROUP BY department ORDER BY department;
```

One result row per department. A company-wide mean would weight these department averages by their non-null salary counts.

### Alternative approach

```sql
WITH totals AS (SELECT department,COUNT(*) AS headcount,SUM(salary) AS total,COUNT(salary) AS known FROM employees GROUP BY department) SELECT department,headcount,ROUND(total,2) AS total_salary,ROUND(1.0*total/NULLIF(known,0),2) AS avg_salary FROM totals ORDER BY department;
```

Calculate the average from the sum and the count of non-NULL salaries. Headcount is not the denominator if salary is missing.

### Common mistake and fix
- Mistake: Selecting name with GROUP BY department.
- Fix: Do not select arbitrary source attributes from aggregate groups; group by them or compute a meaningful aggregate.

### Edge cases
- NULL department values form a group in standard GROUP BY.
- A missing department has no group row unless an external dimension supplies it.

### Quick revision
- State group grain and measure.
- Verify total grouped counts reconcile.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SQLite may allow bare selected columns; avoid this nonportable behavior.
- **postgresql:** Require grouped or aggregated expressions except certain functional dependencies.
- **mysql:** ONLY_FULL_GROUP_BY normally rejects ambiguous non-aggregates.
- **sqlserver:** All non-aggregated selected columns generally need grouping.

### Retrieval check
Try without looking: GROUP BY city,signup_month produces which grain?

A. One row per customer
B. One row per city only
C. One row per city-month combination
D. Always one row

Answer: C. Every distinct combination defines a group.

## 4-3 • WHERE versus HAVING

### Outcomes
- Apply row predicates before grouping
- Filter group metrics with HAVING
- Read logical query order

**Prerequisite:** 4-2

### Keyword walkthrough
- **WHERE:** filters individual registration rows
- **GROUP BY:** groups city values
- **HAVING:** filters group counts
- **ORDER BY DESC:** highest registration count first

### Key concepts
- **Two distinct questions:** Sales asks for cities with at least two signups in January. January eligibility is a row filter. The threshold on count is a group filter. Applying threshold to rows is impossible before groups exist.
- **Execution order:** FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY. SQL optimizers may rearrange physical execution while preserving these semantics. Use HAVING for aggregate predicates.
- **Audit the threshold:** Run the grouped query without HAVING and inspect all group counts. Then add HAVING. Test exactly two to ensure the operator implements “at least”.

### Worked business question
Which cities have two or more signups in January?

```sql
SELECT city,COUNT(*) AS registrations FROM customers WHERE signup_date>='2026-01-01' AND signup_date<'2026-02-01' AND city IS NOT NULL GROUP BY city HAVING COUNT(*)>=2 ORDER BY registrations DESC,city;
```

Date and location conditions constrain source records; HAVING filters the resulting city groups.

### Alternative approach

```sql
WITH registrations_by_city AS (SELECT city,COUNT(*) AS registrations FROM customers WHERE signup_date>='2026-01-01' AND signup_date<'2026-02-01' AND city IS NOT NULL GROUP BY city) SELECT city,registrations FROM registrations_by_city WHERE registrations>=2 ORDER BY registrations DESC,city;
```

Use a CTE as the aggregate relation and filter its already-computed count with WHERE. This is equivalent to HAVING in the original grouping query.

### Common mistake and fix
- Mistake: Using WHERE COUNT(*)>=2.
- Fix: Place group aggregate predicates in HAVING; repeat aggregate rather than depend on a SELECT alias.

### Edge cases
- A threshold may leave zero groups, which is valid.
- HAVING without GROUP BY can operate on one implicit aggregate group in supported engines.

### Quick revision
- Write row filter and group filter separately.
- Test exact thresholds.

### Dialect notes (reference only outside SQLite)
- **sqlite:** HAVING supports group predicates; prefer COUNT(*) expression instead of relying on aliases.
- **postgresql:** HAVING supports aggregate filtering; SELECT alias not ordinarily available there.
- **mysql:** HAVING may permit SELECT aliases; avoid for portability.
- **sqlserver:** HAVING aggregate filters supported; SELECT alias unavailable there.

### Retrieval check
Try without looking: Which clause selects departments with mean salary above 70,000?

A. WHERE AVG(salary)>70000
B. HAVING AVG(salary)>70000
C. ORDER BY AVG(salary)>70000
D. LIMIT AVG(salary)

Answer: B. HAVING filters evaluated groups.

## 4-4 • DISTINCT and conditional aggregates

### Outcomes
- Distinguish DISTINCT and COUNT(DISTINCT)
- Build a conditional count
- Compute ratios without dividing by zero

**Prerequisite:** 4-3

### Keyword walkthrough
- **SUM CASE:** counts qualifying rows with 1/0 flags
- **COUNT DISTINCT CASE:** counts unique qualifying customer IDs
- **NULLIF:** converts denominator zero to NULL
- **100.0*:** computes percent with noninteger arithmetic

### Key concepts
- **Choose metric grain:** A cancellation rate counts cancelled orders divided by all eligible orders, not cancelled payment attempts or cancelled customers. Unique buyers require COUNT(DISTINCT customer_id) after establishing eligible completed orders.
- **Conditional aggregation:** CASE can produce 1 for matching rows and 0 for others; SUM counts those matches. COUNT(CASE WHEN ... THEN id END) instead omits nonmatching NULLs. Distinct can be nested inside this count for unique matching entities.
- **Reconcile:** If statuses are exhaustive and known, completed + pending + cancelled should equal all orders. If data can contain unknown/new statuses, report an other bucket.

### Worked business question
Calculate completed-order share and distinct customers who completed an order.

```sql
SELECT COUNT(*) AS orders,SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,COUNT(DISTINCT CASE WHEN status='completed' THEN customer_id END) AS buyers,ROUND(100.0*SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),2) AS completion_pct FROM orders;
```

Conditional order count and unique buyer count are different metrics. Both use the same eligible order source.

### Alternative approach

```sql
WITH totals AS (SELECT COUNT(*) AS orders,(SELECT SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) FROM orders) AS completed,(SELECT COUNT(DISTINCT customer_id) FROM orders WHERE status='completed') AS buyers FROM orders) SELECT orders,completed,buyers,ROUND(100.0*completed/NULLIF(orders,0),2) AS completion_pct FROM totals;
```

Separate counts into subqueries to see their denominators. Keep SUM's NULL behavior when the orders table is empty; the guarded percentage also remains NULL.

### Common mistake and fix
- Mistake: COUNT(CASE WHEN condition THEN 1 ELSE 0 END).
- Fix: For conditional COUNT, omit ELSE or return NULL; for SUM use ELSE 0.

### Edge cases
- A NULL customer ID does not contribute to distinct customer counts.
- On an empty table SUM may return NULL; define no-population display separately from zero success.

### Quick revision
- Reconcile conditional bins to population.
- Use denominator guards and avoid counting non-null zero as a positive.

### Dialect notes (reference only outside SQLite)
- **sqlite:** CASE aggregate and COUNT(DISTINCT expression) supported; aggregate FILTER supported in newer SQLite.
- **postgresql:** CASE and FILTER supported; distinct and null semantics follow standard.
- **mysql:** CASE aggregate supported; no standard FILTER clause.
- **sqlserver:** Use SUM/COUNT with CASE; FILTER not supported.

### Retrieval check
Try without looking: Why does COUNT(CASE WHEN flag=1 THEN 1 ELSE 0 END) count all rows?

A. COUNT counts all non-null expressions, including zero
B. COUNT counts only ones
C. CASE always returns NULL
D. COUNT rounds each value

Answer: A. Both 1 and 0 are non-null, so COUNT includes them.

## Unit glossary

- **Denominator:** Population or total against which a metric is divided.
- **Weighted mean:** Sum of weighted values divided by sum of weights.
- **Dimension:** Attribute used to divide a population into groups.
- **Measure:** Numeric metric summarized for each group.
- **Eligibility filter:** Predicate applied before aggregation.
- **Group filter:** Predicate applied to groups after aggregation.
- **Conditional aggregate:** Aggregate over only records satisfying a predicate.
- **Distinct entity count:** Number of unique non-null entity identifiers in eligible records.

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
