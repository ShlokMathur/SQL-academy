# SQL Academy • Unit 12: SQL portfolio and interview readiness

**Focus:** Apply the complete workflow to business cases, multi-stage reporting and realistic technical interviews. Document definitions and limitations as part of the deliverable.

**Suggested study time:** 290 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 12-1 • Portfolio project: commerce performance

### Outcomes
- Translate a vague business problem into measurable outputs
- Develop a reliable customer-level dataset
- Deliver a concise stakeholder report

**Prerequisite:** 11-4

### Keyword walkthrough
- **WITH g:** aggregates completed-order lines by customer
- **LEFT JOIN:** retains non-buyers
- **COALESCE city:** labels missing geography
- **COUNT(g.customer_id):** counts buyers with matched aggregate
- **GROUP BY city:** sets report grain

### Key concepts
- **Define the brief:** Stakeholders need buyer activity and gross order value, not unexplained SQL snippets. Write a business problem, reporting date, metric contracts, and expected deliverables. Be explicit that the data is fictional and no causal claim is supported.
- **Layer the query:** Establish customers as population, aggregate completed-order line value separately, aggregate eligible event days separately, then join summaries. This prevents order×event fan-out and includes customers with no activity.
- **Tell an evidence-based story:** Summarize high-level observations, caveats and next questions. Include source schema, query, result table, validation counts, and a reproducible readme in the portfolio.

### Worked business question
Profile cities by completed buyers and gross completed-order value.

```sql
WITH g AS (SELECT o.customer_id,SUM(i.quantity*i.unit_price) AS gross FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.status='completed' GROUP BY o.customer_id) SELECT COALESCE(c.city,'Unknown') AS city,COUNT(*) AS customers,COUNT(g.customer_id) AS buyers,ROUND(SUM(COALESCE(g.gross,0)),2) AS gross FROM customers c LEFT JOIN g ON g.customer_id=c.customer_id GROUP BY COALESCE(c.city,'Unknown') ORDER BY gross DESC,city;
```

This estimates buyer counts where eligible orders have lines, so missing-line orders require a quality check before treating them as nonbuyers. The fictional data has lines for all orders.

### Alternative approach

```sql
WITH per_customer AS (SELECT c.customer_id,COALESCE(c.city,'Unknown') AS city,(SELECT SUM(i.quantity*i.unit_price) FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.customer_id=c.customer_id AND o.status='completed') AS gross,CASE WHEN EXISTS(SELECT 1 FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.customer_id=c.customer_id AND o.status='completed') THEN 1 ELSE 0 END AS has_lines FROM customers c) SELECT city,COUNT(*) AS customers,SUM(has_lines) AS buyers,ROUND(SUM(COALESCE(gross,0)),2) AS gross FROM per_customer GROUP BY city ORDER BY gross DESC,city;
```

Compute one customer’s gross and eligible-line existence independently, then aggregate by city. This preserves the original definition of buyer: an eligible order with a matching line, not merely an order record.

### Common mistake and fix
- Mistake: Showing dashboard screenshots without definitions, reproducible SQL or validation.
- Fix: Ship a small portfolio package with problem statement, schema, SQL, outputs, checks, caveats and narrative.

### Edge cases
- City can be unknown; report that category transparently.
- If purchase volume differs, compare per-customer and per-buyer rates, not just totals.

### Quick revision
- Supply the metric definitions and validation evidence.
- Avoid causal conclusions from descriptive summaries.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Browser lab runs SQLite; portfolio specifies engine and fixture.
- **postgresql:** PostgreSQL port needs explicit compatible date and type functions.
- **mysql:** MySQL port should use compatible grouping and date functions.
- **sqlserver:** SQL Server port should adapt date and limiting syntax.

### Retrieval check
Try without looking: Which portfolio deliverable best demonstrates SQL skills?

A. Chart alone
B. SQL alone with no problem
C. Reproducible brief, schema, SQL, result checks and business interpretation
D. Invented employer endorsement

Answer: C. A complete traceable artifact demonstrates both technical and analyst reasoning.

## 12-2 • Case study: business analysis and operational data

### Outcomes
- Break down an analytical request into small queries
- Calculate an employee hierarchy summary
- Analyze order status and successful payment adoption

**Prerequisite:** 12-1

### Keyword walkthrough
- **GROUP BY:** forms department totals
- **COUNT(*):** counts employee records
- **MIN:** earliest canonical hire date
- **MAX:** latest canonical hire date
- **ORDER BY:** sorts headcount and ties

### Key concepts
- **Convert the brief:** An operations leader asks “Where is staffing weak?” Clarify whether that is headcount, hiring pipeline, workload, vacancies or turnover. The employees table shows staff snapshot attributes but does not contain demand or vacancy targets.
- **State what is measurable:** Headcount and salary distribution can be reported at department grain; understaffing cannot be concluded without target headcount or workload. Document what data is missing and what additional fields would resolve the question.
- **Acceptance test:** Define output rows, columns, thresholds, exclusions and date cutoff. Validate totals with sample groups and include missing values in data quality review. Present findings to stakeholders in ordinary language.

### Worked business question
Report department headcount and most recent hire date for operational review.

```sql
SELECT department,COUNT(*) AS headcount,MIN(hire_date) AS earliest_hire,MAX(hire_date) AS latest_hire FROM employees GROUP BY department ORDER BY headcount DESC,department;
```

This is descriptive staffing, not vacancy or productivity measurement. The data has no status/history of departures, so avoid asserting historical headcount.

### Alternative approach

```sql
WITH summary AS (SELECT DISTINCT department,COUNT(*) OVER(PARTITION BY department) AS headcount,MIN(hire_date) OVER(PARTITION BY department) AS earliest_hire,MAX(hire_date) OVER(PARTITION BY department) AS latest_hire FROM employees) SELECT department,headcount,earliest_hire,latest_hire FROM summary ORDER BY headcount DESC,department;
```

Window calculations preserve rows; DISTINCT then reduces identical results to one row per department. The original GROUP BY expresses this target grain more directly.

### Common mistake and fix
- Mistake: Inferring understaffing or poor productivity solely from low headcount.
- Fix: Ask for demand, staffing targets and role context; clearly label data limitations.

### Edge cases
- A snapshot without effective dates cannot reliably reconstruct prior headcount.
- Salary data can be sensitive; publish only authorized aggregate metrics.

### Quick revision
- Clarify stakeholder intent and limits.
- Write metric definitions and checks before SQL.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SQLite supports group aggregates; data is fictional.
- **postgresql:** PostgreSQL typed dates and roles can support controlled reporting.
- **mysql:** MySQL typed dates and permissions can support reporting models.
- **sqlserver:** SQL Server schemas, roles and date types can support controlled operational reports.

### Retrieval check
Try without looking: The employee table contains staff but no workload or target count. Which conclusion is defensible?

A. A smaller team is automatically understaffed
B. Department headcounts can be measured, understaffing needs more evidence
C. Every employee is underpaid
D. Historical attrition is proven

Answer: B. The dataset does not support demand or vacancy conclusions.

## 12-3 • SQLite vs PostgreSQL, MySQL and SQL Server

### Outcomes
- Recognize portable SQL patterns
- Translate common date and limit operations
- Handle integer division and NULL ordering explicitly

**Prerequisite:** 12-2

### Keyword walkthrough
- **STRFTIME:** creates SQLite-specific month label
- **GROUP BY month expression:** groups registrations by month
- **COUNT(*):** counts rows
- **ORDER BY:** sorts YYYY-MM labels

### Key concepts
- **Start with portable SQL:** Projection, WHERE, explicit joins, CASE, GROUP BY, CTEs and many window functions are shared across modern engines. Date functions, pagination, casts and string behavior are more variable. Do not assume identical behavior for null ordering or integer arithmetic.
- **Convert one difference at a time:** For a monthly signup bucket, use strftime in SQLite, date_trunc or to_char in PostgreSQL, DATE_FORMAT in MySQL, and an explicit date construction or formatting function in SQL Server. Ensure result type and timezone remain comparable.
- **Test with boundaries:** Porting is not just syntactic translation: check end-of-month and leap dates, nulls, ties, case sensitivity, decimal division, and timestamp cutoffs. Note engine version and sample fixture.

### Worked business question
Build a SQLite monthly signup report and identify syntax that must be ported.

```sql
SELECT STRFTIME('%Y-%m',signup_date) AS signup_month,COUNT(*) AS signups FROM customers GROUP BY STRFTIME('%Y-%m',signup_date) ORDER BY signup_month;
```

The grouping and count are broadly portable; the STRFTIME formatting expression is SQLite-specific. A production port should preserve the month’s type or label contract.

### Alternative approach

```sql
SELECT SUBSTR(signup_date,1,7) AS signup_month,COUNT(*) AS signups FROM customers GROUP BY SUBSTR(signup_date,1,7) ORDER BY signup_month;
```

A string prefix matches the formatted month for canonical ISO calendar dates only. For typed dates, use the target engine’s calendar functions and verify malformed values, timezone and output type.

### Common mistake and fix
- Mistake: Copying SQLite date functions unchanged into another dialect.
- Fix: Map the calendar expression, pagination and casts to the target, then compare test outputs.

### Edge cases
- Versions may lack some window or set operators.
- Collation, NULL placement and timezone defaults can alter sorted or filtered results.

### Quick revision
- Label the runtime dialect before writing.
- Validate semantics, not only successful parsing.

### Dialect notes (reference only outside SQLite)
- **sqlite:** strftime('%Y-%m',date) and LIMIT work here.
- **postgresql:** to_char(date,'YYYY-MM') for a month label; date_trunc for date grain; LIMIT.
- **mysql:** DATE_FORMAT(date,'%Y-%m') for label; LIMIT.
- **sqlserver:** CONVERT(char(7),date,120) for a label on a compatible typed date; TOP or OFFSET/FETCH.

### Retrieval check
Try without looking: Which SQLite expression usually requires translation when targeting SQL Server?

A. COUNT(*)
B. WHERE id=1
C. STRFTIME('%Y-%m',d)
D. GROUP BY city

Answer: C. STRFTIME is a SQLite date formatting function.

## 12-4 • Preparing for live SQL interviews

### Outcomes
- Clarify requirements before typing
- Solve with progressive CTEs and narrate tradeoffs
- Test tricky cases under interview pressure

**Prerequisite:** 12-3

### Keyword walkthrough
- **WITH:** builds reusable aggregate relation
- **SUM:** adds historical line value
- **JOIN:** matches eligible orders to lines
- **LEFT JOIN:** retains entire customer population
- **COALESCE:** applies zero-reporting rule

### Key concepts
- **First minute:** Restate desired population, output grain, time bounds and tie policy. Ask whether zero-activity entities must be included; if no clarification is possible, state a reasonable assumption.
- **Build and inspect:** Sketch input tables and keys. Implement in named query layers. Run each layer and compare expected row counts. Finish the requested query before optimization and explain why the join and denominator are correct.
- **Communicate tradeoffs:** Demonstrate the result on small edge cases. Explain a potential performance plan without claiming speedup before measurement. If requirements are ambiguous, state exactly where a different choice would change results.

### Worked business question
Return all customers and their total completed-order value, ordered by contribution.

```sql
WITH g AS (SELECT o.customer_id,SUM(i.quantity*i.unit_price) AS gross FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.status='completed' GROUP BY o.customer_id) SELECT c.customer_id,COALESCE(g.gross,0) AS gross FROM customers c LEFT JOIN g ON g.customer_id=c.customer_id ORDER BY gross DESC,c.customer_id;
```

The output includes nonbuyers with zero contribution and uses a stable tie-break. If completed orders with missing lines are possible, qualify the zero-fill rule and add data quality checks.

### Alternative approach

```sql
SELECT c.customer_id,COALESCE((SELECT SUM(i.quantity*i.unit_price) FROM orders o JOIN order_items i ON i.order_id=o.order_id WHERE o.customer_id=c.customer_id AND o.status='completed'),0) AS gross FROM customers c ORDER BY gross DESC,c.customer_id;
```

Use a scalar sum per customer rather than a grouped join. Both retain zero-contribution customers and sort deterministically. Explain eligibility, historical price, missing line behavior and tie-break in an interview.

### Common mistake and fix
- Mistake: Jumping into code before confirming output grain and denominator.
- Fix: Start with a concise metric contract, then show correct and testable layers.

### Edge cases
- An interviewer may intentionally provide missing or duplicate data.
- Multiple correct query structures may return equivalent results; explain tradeoffs instead of defending one arbitrary syntax.

### Quick revision
- Restate the question and assumptions.
- Write correct logic, test boundaries, then explain performance.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Use the provided SQLite IDE for timed practice; runtime syntax is explicit.
- **postgresql:** Adapt date and formatting expressions depending on interviewer environment.
- **mysql:** Confirm MySQL version and SQL mode, especially grouped columns.
- **sqlserver:** Confirm T-SQL syntax and version before choosing LIMIT or date functions.

### Retrieval check
Try without looking: What should you clarify first when asked for “top three customers by spending”?

A. Which font to use
B. Whether top means ties or exact rows, population and time window
C. Which CTE alias is shortest
D. Whether to use all records regardless of status

Answer: B. Tie policy, eligible population, time and metric definition determine the query.

## Unit glossary

- **Portfolio artifact:** Reproducible project evidence showing problem solving and analysis.
- **Metric traceability:** Ability to map a reported number to source and transformation rules.
- **Acceptance criteria:** Observable conditions a deliverable must satisfy.
- **Snapshot:** State captured at a particular point, not a complete event history.
- **SQL dialect:** Database-specific implementation and extensions of SQL.
- **Portability:** Ability to preserve behavior across target engines after appropriate adaptation.
- **Interview metric contract:** Stated output, grain, eligibility, formula and edge-case rules.
- **Independent verification:** Testing expected outcomes without relying solely on the query under evaluation.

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
