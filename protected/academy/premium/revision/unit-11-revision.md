# SQL Academy • Unit 11: Advanced query patterns and troubleshooting

**Focus:** Practice repeatable patterns for finding consecutive days, ranking, deduplicating, building date series, and validating results.

**Suggested study time:** 265 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 11-1 • Gaps, islands and consecutive activity

### Outcomes
- Identify true consecutive days
- Build a stable group key with row numbers
- Find user streaks without double counting

**Prerequisite:** 10-4

### Keyword walkthrough
- **DISTINCT:** removes repeated activity dates
- **ROW_NUMBER:** numbers days within customer
- **JULIANDAY minus row_number:** constant marker for consecutive days
- **GROUP BY marker:** counts each island
- **MAX:** longest island

### Key concepts
- **Deduplicate dates:** User 1 may open an app five times in a day. The streak grain is unique user-day, not event. Normalize event timestamps to the chosen business date first.
- **Invariant:** For consecutive dates, Julian day increases by one and ROW_NUMBER increases by one, so their difference stays constant within an island. A missing calendar day changes that difference. Group by both user and invariant, then count distinct days.
- **Check failure boundaries:** Use test data containing simultaneous events, missing days, and multiple separated streaks. A user who is active Monday, Wednesday and Friday does not have a three-day streak.

### Worked business question
Find the longest continuous active-day streak for each observed customer.

```sql
WITH d AS (SELECT DISTINCT customer_id,event_date FROM events WHERE event_date IS NOT NULL), islands AS (SELECT customer_id,event_date,JULIANDAY(event_date)-ROW_NUMBER() OVER(PARTITION BY customer_id ORDER BY event_date) AS marker FROM d), lengths AS (SELECT customer_id,marker,COUNT(*) AS streak FROM islands GROUP BY customer_id,marker) SELECT customer_id,MAX(streak) AS longest_streak FROM lengths GROUP BY customer_id ORDER BY customer_id;
```

The invariant groups true calendar-day runs and MAX summarizes the longest one per customer. Customers with no observed events need a separate left join if required.

### Alternative approach

```sql
WITH d AS (SELECT DISTINCT customer_id,event_date FROM events WHERE event_date IS NOT NULL), marks AS (SELECT customer_id,event_date,CASE WHEN JULIANDAY(event_date)-JULIANDAY(LAG(event_date) OVER(PARTITION BY customer_id ORDER BY event_date))=1 THEN 0 ELSE 1 END AS start_flag FROM d), labels AS (SELECT customer_id,event_date,SUM(start_flag) OVER(PARTITION BY customer_id ORDER BY event_date ROWS UNBOUNDED PRECEDING) AS island FROM marks), lengths AS (SELECT customer_id,island,COUNT(*) AS streak FROM labels GROUP BY customer_id,island) SELECT customer_id,MAX(streak) AS longest_streak FROM lengths GROUP BY customer_id ORDER BY customer_id;
```

Instead of the date-minus-row-number marker, flag every new consecutive sequence and cumulatively number islands. Deduplicate event dates first; both patterns assume calendar-day data.

### Common mistake and fix
- Mistake: Using COUNT(*) directly on events to represent streak length.
- Fix: Deduplicate days before numbering and group consecutive islands.

### Edge cases
- Missing calendar days separate islands.
- Multiple users may have identical markers; group by user too.

### Quick revision
- Deduplicate user-days.
- Test duplicates and missing dates before ranking.

### Dialect notes (reference only outside SQLite)
- **sqlite:** JULIANDAY(date)-ROW_NUMBER works on date-only ISO values.
- **postgresql:** Use date - integer row_number cast or interval arithmetic.
- **mysql:** Subtract row-number days with date arithmetic in a staged query.
- **sqlserver:** Use DATEADD(day,-row_number,date) with compatible numeric types.

### Retrieval check
Try without looking: Active dates May 1, May 2, May 4, May 5 have which longest streak?

A. 4
B. 3
C. 2
D. 1

Answer: C. May 3 separates two islands of two consecutive dates each.

## 11-2 • Top N, latest records and deterministic ties

### Outcomes
- Rank within each group
- Understand ties in top N
- Deduplicate by deterministic business rules

**Prerequisite:** 11-1

### Keyword walkthrough
- **ROW_NUMBER:** assigns exactly one rank per row
- **PARTITION BY:** ranks separately per customer
- **ORDER BY date DESC,id DESC:** resolves ties
- **WHERE rn=1:** returns latest row

### Key concepts
- **Clarify latest:** An order timestamp can tie between two records. product_id/order_id can break ties when it is a stable unique identifier and business accepts that policy. Do not assume MAX(date) uniquely identifies a record.
- **Rank in a stage:** ROW_NUMBER partitions by entity and orders candidate rows. Filter rn=1 outside the ranking SELECT. A JOIN to a MAX(date) subquery can return multiple tie rows unless ties are explicitly wanted.
- **Explain the population:** If the request is latest successful attempt, filter status=success before ranking. If the request is latest attempt regardless of status and then check success, rank first and filter after. These are different questions.

### Worked business question
Return each buyer’s most recent completed order with one deterministic winner.

```sql
WITH r AS (SELECT customer_id,order_id,order_date,ROW_NUMBER() OVER(PARTITION BY customer_id ORDER BY order_date DESC,order_id DESC) AS rn FROM orders WHERE status='completed') SELECT customer_id,order_id,order_date FROM r WHERE rn=1 ORDER BY customer_id;
```

Ranking after completed eligibility finds the latest completed order. Buyers without completed orders do not appear unless joined from customers.

### Alternative approach

```sql
SELECT o.customer_id,o.order_id,o.order_date FROM orders o WHERE o.status='completed' AND NOT EXISTS(SELECT 1 FROM orders p WHERE p.customer_id IS o.customer_id AND p.status='completed' AND ((p.order_date IS NOT NULL AND o.order_date IS NULL) OR p.order_date>o.order_date OR (p.order_date IS o.order_date AND p.order_id>o.order_id))) ORDER BY o.customer_id;
```

Choose each completed record with no later eligible record; the higher unique order ID breaks ties. The explicit NULL comparison preserves SQLite descending-date ordering, which places NULL last.

### Common mistake and fix
- Mistake: Selecting MAX(order_date) alongside an arbitrary order_id.
- Fix: Use deterministic ranking or explicitly return all ties; validate intended filters before/after rank.

### Edge cases
- Two orders on the same date need a documented tie-break rule.
- NULL date ordering differs by engine; decide whether unknown dates qualify.

### Quick revision
- Write whether filter is before or after latest selection.
- Choose a stable tie policy.

### Dialect notes (reference only outside SQLite)
- **sqlite:** ROW_NUMBER and CTE available in modern SQLite.
- **postgresql:** ROW_NUMBER, DISTINCT ON (PostgreSQL-specific alternative).
- **mysql:** ROW_NUMBER requires modern MySQL.
- **sqlserver:** ROW_NUMBER and CTE supported; TOP with ties has different semantics.

### Retrieval check
Try without looking: What is the difference between “latest successful payment” and “latest payment if successful”?

A. No difference ever
B. First filters before ranking; second filters after ranking
C. Both require no ordering
D. First must exclude customers

Answer: B. The candidate population differs, so the result may differ.

## 11-3 • Complete time series and rolling metrics

### Outcomes
- Build a calendar date spine with recursive CTE
- Show zero-activity days
- Calculate a rolling average using a ROWS frame

**Prerequisite:** 11-2

### Keyword walkthrough
- **WITH RECURSIVE:** builds a series of days
- **UNION ALL:** appends next date
- **LEFT JOIN:** fills missing activity days
- **COALESCE:** reports missing count as zero
- **ROWS 2 PRECEDING:** adds current and prior two calendar rows

### Key concepts
- **Date spine:** A transaction table naturally omits dates with no events. Create a calendar covering the reporting interval, aggregate events per date, and left join the results to the calendar. Zero represents no observed eligible records when data completeness is established.
- **Window semantics:** A three-row frame is a three-calendar-day frame only after one row per calendar date is guaranteed. Include a sufficient lookback before the requested display start, or label early partial windows.
- **Bound recursion:** Specify both calendar start and exclusive/inclusive end. Recursive CTEs must progress and terminate; avoid unbounded generation. Permanent date dimensions are often better for recurring reporting.

### Worked business question
Build a seven-day January calendar with daily orders and three-day rolling count.

```sql
WITH RECURSIVE days(d) AS (SELECT '2026-01-01' UNION ALL SELECT date(d,'+1 day') FROM days WHERE d<'2026-01-07'), daily AS (SELECT order_date,COUNT(*) AS n FROM orders GROUP BY order_date), filled AS (SELECT d,COALESCE(n,0) AS orders FROM days LEFT JOIN daily ON daily.order_date=days.d) SELECT d,orders,SUM(orders) OVER(ORDER BY d ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS last_3_days FROM filled ORDER BY d;
```

The first two days have partial rolling windows because earlier days are not generated. Later values represent three calendar rows.

### Alternative approach

```sql
WITH days(d) AS (VALUES('2026-01-01'),('2026-01-02'),('2026-01-03'),('2026-01-04'),('2026-01-05'),('2026-01-06'),('2026-01-07')), filled AS (SELECT d,(SELECT COUNT(*) FROM orders WHERE order_date=days.d) AS orders FROM days) SELECT f.d,f.orders,(SELECT SUM(p.orders) FROM filled p WHERE p.d BETWEEN date(f.d,'-2 days') AND f.d) AS last_3_days FROM filled f ORDER BY f.d;
```

An explicit seven-day calendar and correlated range total reproduce the rolling metric. The recursive date spine scales to other periods without manually writing all dates.

### Common mistake and fix
- Mistake: Rolling over raw sparse transaction dates.
- Fix: Generate calendar rows and aggregate to one row per day first.

### Edge cases
- A missing pipeline batch should be marked incomplete rather than treated as zero activity.
- Calendar bound and timezone definition are part of the metric contract.

### Quick revision
- Separate no-data from zero activity.
- Generate lookback periods for complete windows.

### Dialect notes (reference only outside SQLite)
- **sqlite:** WITH RECURSIVE and date(d,'+1 day') support bounded generation.
- **postgresql:** generate_series on dates/timestamps can create a calendar.
- **mysql:** Use bounded recursive CTE or durable calendar table, observing recursion limits.
- **sqlserver:** Recursive CTE uses WITH and server recursion limit; date spine table preferable for large spans.

### Retrieval check
Try without looking: Which prerequisite makes ROWS 6 PRECEDING a seven-calendar-day window?

A. One row per ordered calendar day
B. Seven random orders
C. ORDER BY event type
D. Duplicate all dates

Answer: A. A complete daily spine creates the one-row-per-day relationship.

## 11-4 • Debugging, tests and SQL data quality

### Outcomes
- Debug a query in stages
- Spot orphan rows and NULL issues
- Validate grain and totals independently

**Prerequisite:** 11-3

### Keyword walkthrough
- **COUNT:** reports failure counts
- **GROUP BY HAVING:** identifies duplicate key groups
- **NOT IN OR IS NULL:** checks allowed values including missing
- **UNION ALL:** stacks named test results

### Key concepts
- **Begin with evidence:** If revenue doubles, compare source counts and distinct keys before and after each join or filter. Check source changes, predicate definitions, grain and fan-out in sequence. Do not randomly add DISTINCT as a patch.
- **Quality tests:** Assert uniqueness at expected grain, no unexpected nulls, accepted status values, valid references, plausible dates and reconciliation between related metrics. Build small fixtures with boundary and failure cases.
- **Different observers:** A query that returns a correct number once may fail after data changes. Test multiple datasets, empty results, ties, duplicates and missing keys. Record the expected result independently from the implementation.

### Worked business question
Audit duplicates at the intended customer key and unexpected order statuses in a compact report.

```sql
SELECT 'duplicate_customer_id' AS test,COUNT(*) AS failures FROM (SELECT customer_id FROM customers GROUP BY customer_id HAVING COUNT(*)>1) UNION ALL SELECT 'unexpected_status',COUNT(*) FROM orders WHERE status IS NULL OR status NOT IN ('completed','pending','cancelled') ORDER BY test;
```

Each assertion returns a failure count; zero means that particular test passed for this data, not proof of all business correctness.

### Alternative approach

```sql
SELECT 'duplicate_customer_id' AS test,(SELECT COUNT(*) FROM (SELECT customer_id FROM customers GROUP BY customer_id HAVING COUNT(*)>1)) AS failures UNION ALL SELECT 'unexpected_status',(SELECT COUNT(*) FROM orders WHERE status IS NULL OR status NOT IN ('completed','pending','cancelled')) ORDER BY test;
```

Each named assertion is a scalar subquery, so each returns a failure count regardless of how many violations exist. Count duplicate-key groups, not their rows, as the original does.

### Common mistake and fix
- Mistake: Treating every surprising result as a SQL syntax problem.
- Fix: Isolate semantic failures by comparing expected grain, population and independent totals; then debug syntax or performance.

### Edge cases
- A test may pass vacuously on an empty dataset; test volume/completeness as well.
- New valid status codes need business review and updated accepted-value tests.

### Quick revision
- Test grain and population before rewriting.
- Use separate completeness and validity assertions.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Use executable assertions as SELECT reports; inspect PRAGMA when diagnosing schema.
- **postgresql:** Use constraints and reproducible test fixtures; EXPLAIN for performance issues.
- **mysql:** Use explicit SQL modes and constraint checks; test with representative data.
- **sqlserver:** Use TRY_CONVERT for parsing checks where appropriate and explicit quality tests.

### Retrieval check
Try without looking: A uniqueness audit returns zero duplicate keys but the source table is empty. What is true?

A. Every business metric is proven correct
B. Uniqueness passed vacuously; completeness still needs checking
C. Database must be corrupted
D. Duplicate test must fail

Answer: B. The uniqueness test alone does not prove that required population exists.

## Unit glossary

- **Island:** Maximal consecutive sequence of eligible observations.
- **Gap:** Missing position separating consecutive sequences.
- **Latest eligible record:** Most recent record satisfying defined conditions.
- **Deterministic winner:** One chosen record with a stable complete ordering.
- **Date spine:** Complete sequence of reporting dates, including no-activity days.
- **Rolling window:** Measure across a moving time span ending on each observation.
- **Assertion:** A documented condition expected to be true for correct data/results.
- **Regression test:** Repeatable test detecting unintended change to previous behavior.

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
