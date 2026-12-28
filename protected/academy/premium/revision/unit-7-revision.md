# SQL Academy • Unit 7: Window functions: analysis across rows

**Focus:** Compare rows without collapsing detail. Learn ranking, partitions, cumulative totals and changes over time; then apply them to business questions.

**Suggested study time:** 240 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 7-1 • Understand OVER and PARTITION BY

### Outcomes
- Explain aggregate versus window functions
- Calculate a group metric beside each row
- Choose a partition that matches a business question

**Prerequisite:** 6-4

### Keyword walkthrough
- **OVER:** preserves individual output rows
- **PARTITION BY:** defines each department scope
- **AVG:** computes partition average
- **ROUND:** rounds the displayed average and difference

### Key concepts
- **Compare grouping and windows:** GROUP BY department removes employee detail and returns departmental summaries. AVG(salary) OVER(PARTITION BY department) attaches the department benchmark to every employee. The output grain remains one employee.
- **Logical evaluation:** WHERE filters the population before window functions. A window partition sees only surviving input rows; if comparing an employee to the entire company, do not first filter to one department unless the comparison should be departmental.
- **Inspect partition statistics:** Include department, salary, average salary and count over the partition. This makes changes in peer groups explicit and the benchmark auditable.

### Worked business question
Compare employee pay to their department average.

```sql
SELECT employee_id,name,department,salary,ROUND(AVG(salary) OVER(PARTITION BY department),2) AS dept_avg,ROUND(salary-AVG(salary) OVER(PARTITION BY department),2) AS delta FROM employees ORDER BY department,employee_id;
```

One row per employee retains both original pay and the group benchmark without a join.

### Alternative approach

```sql
WITH d AS (SELECT department,AVG(salary) AS dept_avg FROM employees GROUP BY department) SELECT e.employee_id,e.name,e.department,e.salary,ROUND(d.dept_avg,2) AS dept_avg,ROUND(e.salary-d.dept_avg,2) AS delta FROM employees e LEFT JOIN d ON e.department IS d.department ORDER BY e.department,e.employee_id;
```

Aggregate department salaries then join the benchmark back to employee rows. SQLite IS handles a NULL department matching its grouping bucket. Other dialects need their own null-safe comparison.

### Common mistake and fix
- Mistake: Using GROUP BY department while selecting employee name.
- Fix: Use a window aggregate for per-row benchmarking, or join a separate department summary.

### Edge cases
- NULL salaries are excluded from the window AVG.
- A WHERE filter changes the population considered by each window.

### Quick revision
- Decide whether output must preserve detail.
- Check which rows the window can see.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Window functions supported in modern SQLite; PARTITION BY can be omitted for a global partition.
- **postgresql:** Window aggregates extensively supported.
- **mysql:** Window functions supported in MySQL 8+.
- **sqlserver:** OVER(PARTITION BY ...) supported for eligible aggregates.

### Retrieval check
Try without looking: Which expression keeps every employee row while adding a department mean?

A. AVG(salary) GROUP BY department
B. AVG(salary) OVER(PARTITION BY department)
C. SUM(department)
D. DISTINCT salary

Answer: B. A window calculates across related detail rows without collapsing them.

## 7-2 • Rank rows with ROW_NUMBER, RANK and DENSE_RANK

### Outcomes
- Rank records within groups
- Handle ties intentionally
- Find top-N rows using a CTE

**Prerequisite:** 7-1

### Keyword walkthrough
- **DENSE_RANK:** ranks distinct sorted values without gaps
- **PARTITION BY:** resets by department
- **ORDER BY salary DESC:** highest value gets rank one
- **Outer WHERE:** filters computed rank

### Key concepts
- **Tie policy:** Three salaries 90,90,70 produce ROW_NUMBER values 1,2,3; RANK values 1,1,3; DENSE_RANK values 1,1,2. Use a secondary unique key for deterministic row numbers, but omit it from rank comparison when equal primary values should tie.
- **Evaluation order:** Filtering window output in WHERE of the same SELECT is not generally valid because WHERE precedes window evaluation. Compute rank in a CTE or derived table, then filter outside.
- **Business request:** “Top 3 employees” may mean exactly three rows or every employee occupying the first three price/salary levels. Confirm this distinction before implementation.

### Worked business question
Find employees at the two highest distinct salary levels per department.

```sql
WITH ranked AS (SELECT employee_id,name,department,salary,DENSE_RANK() OVER(PARTITION BY department ORDER BY salary DESC) AS level_rank FROM employees WHERE salary IS NOT NULL) SELECT employee_id,name,department,salary,level_rank FROM ranked WHERE level_rank<=2 ORDER BY department,level_rank,employee_id;
```

All ties at the two highest distinct salary levels are included; output may exceed two employees per department.

### Alternative approach

```sql
SELECT * FROM (SELECT e.employee_id,e.name,e.department,e.salary,1+(SELECT COUNT(DISTINCT h.salary) FROM employees h WHERE h.department IS e.department AND h.salary>e.salary) AS level_rank FROM employees e WHERE e.salary IS NOT NULL) WHERE level_rank<=2 ORDER BY department,level_rank,employee_id;
```

Dense rank equals one plus the number of distinct higher salary values in the same department. This naturally preserves ties; the original window function is usually easier to read.

### Common mistake and fix
- Mistake: Adding employee_id to DENSE_RANK order when equal salaries must tie.
- Fix: Rank only the business comparison fields; use employee_id in final output order.

### Edge cases
- NULL salary placement can create an unwanted rank; explicitly exclude or categorize.
- ROW_NUMBER with ties and no unique order has ambiguous winners.

### Quick revision
- Document exact rows versus distinct levels.
- Filter ranks in an outer query.

### Dialect notes (reference only outside SQLite)
- **sqlite:** ROW_NUMBER, RANK and DENSE_RANK supported on modern SQLite.
- **postgresql:** Same ranking semantics; filter ranks in outer query.
- **mysql:** MySQL 8+ supports these ranking functions.
- **sqlserver:** Same ranking functions; deterministic SQL requires unique total ordering for row numbers.

### Retrieval check
Try without looking: Values 9,9,8 receive what DENSE_RANK sequence (descending)?

A. 1,2,3
B. 1,1,3
C. 1,1,2
D. 2,2,1

Answer: C. Equal values share rank and dense rank has no gaps.

## 7-3 • Running totals and window frames

### Outcomes
- Calculate a cumulative total
- Understand the difference between ROWS and RANGE
- Build a rolling moving average

**Prerequisite:** 7-2

### Keyword walkthrough
- **SUM OVER:** computes a cumulative sum without collapsing dates
- **ORDER BY:** determines time sequence
- **ROWS BETWEEN:** specifies actual rows
- **UNBOUNDED PRECEDING:** starts frame at first row

### Key concepts
- **Time ordering:** A cumulative revenue report requires one row per day before summing over sorted days. At transaction grain many rows share a date; a default RANGE frame can include tied peers together, unlike a row-by-row ROWS frame.
- **Frame bounds:** ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW includes all physical ordered rows to this row. ROWS BETWEEN 2 PRECEDING AND CURRENT ROW covers at most three rows, not necessarily three calendar days.
- **Verify totals:** The last cumulative value should equal total eligible revenue. Reconcile separately and ensure missing calendar days are handled if the output needs a continuous time series.

### Worked business question
Find cumulative completed-order counts by order date.

```sql
WITH daily AS (SELECT order_date,COUNT(*) AS orders FROM orders WHERE status='completed' GROUP BY order_date) SELECT order_date,orders,SUM(orders) OVER(ORDER BY order_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_orders FROM daily ORDER BY order_date;
```

Aggregation ensures one row per date, then explicit ROWS frame accumulates chronologically.

### Alternative approach

```sql
WITH daily AS (SELECT order_date,COUNT(*) AS orders FROM orders WHERE status='completed' GROUP BY order_date) SELECT d.order_date,d.orders,(SELECT SUM(p.orders) FROM daily p WHERE p.order_date IS NULL OR p.order_date<=d.order_date) AS running_orders FROM daily d ORDER BY d.order_date;
```

Sum all daily counts through the current date; the explicit NULL predicate includes SQLite’s first-sorted missing-date bucket. The original explicit ROWS frame avoids ambiguity when ordering values repeat. A production date series normally defines how missing dates are handled or excluded.

### Common mistake and fix
- Mistake: Using ROWS 6 PRECEDING and assuming it means seven calendar days on sparse daily data.
- Fix: Build a complete date spine first or use a supported calendar-range method.

### Edge cases
- At the beginning of a series a six-preceding frame is partial.
- Tied ORDER BY values need deterministic ordering if using a detail-level ROWS frame.

### Quick revision
- Preaggregate to intended time grain.
- Reconcile last running value with the total.

### Dialect notes (reference only outside SQLite)
- **sqlite:** ROWS and RANGE supported in modern SQLite; explicit frames recommended.
- **postgresql:** ROWS, RANGE and GROUPS supported with type-specific syntax.
- **mysql:** Modern MySQL supports window frames; inspect supported RANGE interval syntax.
- **sqlserver:** ROWS and RANGE supported with limitations; explicit ROWS is portable.

### Retrieval check
Try without looking: Does ROWS BETWEEN 6 PRECEDING AND CURRENT ROW always mean seven calendar days?

A. Yes
B. No, it means up to seven ordered rows
C. Only in SQLite
D. It includes 6 rows

Answer: B. Rows and elapsed dates differ when dates are missing or duplicated.

## 7-4 • LAG, LEAD and period comparisons

### Outcomes
- Compare current and previous rows
- Handle missing first/last values
- Calculate time between consecutive orders

**Prerequisite:** 7-3

### Keyword walkthrough
- **LAG:** returns previous row’s value
- **PARTITION BY:** restarts per customer
- **ORDER BY date,id:** resolves ties deterministically
- **JULIANDAY difference:** calculates elapsed days in SQLite

### Key concepts
- **Sequence matters:** LAG retrieves data from an earlier row in a partition according to ORDER BY. For order history, use customer_id partition and order_date plus order_id as deterministic order. LEAD retrieves a later row.
- **Interpret first/last:** First row has no predecessor; last has no successor. Default NULL communicates absence. Do not replace with current row or zero unless the metric explicitly defines that fallback.
- **Calendar comparisons:** LAG on sparse dates means previous observed row, not necessarily previous calendar day. For daily percent change, create a date spine when the previous calendar date is required.

### Worked business question
Inspect each customer’s previous completed order date and gap in days.

```sql
WITH h AS (SELECT customer_id,order_id,order_date,LAG(order_date) OVER(PARTITION BY customer_id ORDER BY order_date,order_id) AS prev FROM orders WHERE status='completed') SELECT customer_id,order_id,order_date,prev,CAST(JULIANDAY(order_date)-JULIANDAY(prev) AS INTEGER) AS gap_days FROM h ORDER BY customer_id,order_date,order_id;
```

Filter completed orders before computing history, so the comparison refers to the previous completed order, not any attempt.

### Alternative approach

```sql
WITH h AS (SELECT o.customer_id,o.order_id,o.order_date,(SELECT p.order_date FROM orders p WHERE p.customer_id IS o.customer_id AND p.status='completed' AND ((p.order_date IS NULL AND o.order_date IS NOT NULL) OR p.order_date<o.order_date OR (p.order_date IS o.order_date AND p.order_id<o.order_id)) ORDER BY p.order_date DESC,p.order_id DESC LIMIT 1) AS prev FROM orders o WHERE o.status='completed') SELECT customer_id,order_id,order_date,prev,CAST(JULIANDAY(order_date)-JULIANDAY(prev) AS INTEGER) AS gap_days FROM h ORDER BY customer_id,order_date,order_id;
```

Explicitly search backward using the same date and ID tie-break, including SQLite’s NULL-first ordering. LAG is more concise. First events have NULL previous dates and gaps.

### Common mistake and fix
- Mistake: Using LAG by date but not partitioning by customer.
- Fix: Partition by the business identity and specify deterministic ordering.

### Edge cases
- Same-date consecutive observations legitimately yield zero day gap.
- A missing predecessor yields NULL, not a gap of zero.

### Quick revision
- Partition by the entity.
- Distinguish previous observed event from previous day.

### Dialect notes (reference only outside SQLite)
- **sqlite:** LAG/LEAD supported; JULIANDAY differences for dates.
- **postgresql:** LAG/LEAD supported; DATE subtraction gives day count for dates.
- **mysql:** LAG/LEAD supported; use DATEDIFF(end,start).
- **sqlserver:** LAG/LEAD supported; use DATEDIFF(day,start,end) for boundary count.

### Retrieval check
Try without looking: An employee is the first row within an ordered partition. What does LAG(salary) return without a default?

A. Current salary
B. 0
C. NULL
D. Next employee salary

Answer: C. There is no previous row, so the default is NULL.

## Unit glossary

- **Window partition:** Group of rows available to a window calculation.
- **Benchmark:** Reference value used to compare a detail observation.
- **Rank:** Relative position according to ordered values with defined tie rules.
- **Dense rank:** Ranking without gaps between distinct ordered values.
- **Window frame:** Subset of ordered partition rows used for the current row calculation.
- **Cumulative total:** Sum from the beginning of a series through a cutoff.
- **Lag:** Value drawn from a preceding ordered row.
- **Lead:** Value drawn from a following ordered row.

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
