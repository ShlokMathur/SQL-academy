# SQL Academy • Unit 10: Business analytics with SQL

**Focus:** Turn database rows into trustworthy business metrics, cohorts, funnels and revenue reports. Learn to defend your denominator and reconcile results before sharing.

**Suggested study time:** 245 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 10-1 • KPIs, grain and revenue

### Outcomes
- Define a metric before writing SQL
- Distinguish orders, units, and monetary revenue
- Avoid revenue inflation across one-to-many joins

**Prerequisite:** 9-4

### Keyword walkthrough
- **WITH gross:** restores order grain
- **LEFT JOIN:** preserves missing lines
- **SUM line value:** computes order amount
- **COUNT(*):** counts order rows
- **NULLIF:** guards AOV denominator

### Key concepts
- **Write a metric specification:** For completed orders: count order IDs with status completed during a defined order_date period. For gross transaction value: sum historical quantity×unit_price for eligible order lines. For collections: sum successful payment amounts by paid_date. These are distinct quantities.
- **Denominator and grain:** If AOV means gross revenue per completed order, denominator is completed distinct orders, not customers or payment attempts. Preaggregate line totals to order grain if joining other measures.
- **Reconcile and label:** Include filters and period in the report metadata. Check amounts against source totals and investigate missing lines or payments. Do not claim recognized accounting revenue from an unqualified order value.

### Worked business question
Report gross order value and average order value for completed orders.

```sql
WITH gross AS (SELECT o.order_id,SUM(i.quantity*i.unit_price) AS order_value FROM orders o LEFT JOIN order_items i ON i.order_id=o.order_id WHERE o.status='completed' GROUP BY o.order_id) SELECT COUNT(*) AS completed_orders,ROUND(SUM(order_value),2) AS gross_order_value,ROUND(SUM(order_value)/NULLIF(COUNT(*),0),2) AS aov FROM gross;
```

Gross totals and AOV use one row per completed order. If some completed orders lack lines, investigate rather than silently treating them as a zero-valued sale.

### Alternative approach

```sql
WITH gross AS (SELECT o.order_id,(SELECT SUM(i.quantity*i.unit_price) FROM order_items i WHERE i.order_id=o.order_id) AS order_value FROM orders o WHERE o.status='completed') SELECT COUNT(*) AS completed_orders,ROUND(SUM(order_value),2) AS gross_order_value,ROUND(SUM(order_value)/NULLIF(COUNT(*),0),2) AS aov FROM gross;
```

Use one scalar line total per completed order rather than a join and grouping. Count all eligible orders, including missing lines, while preserving SUM’s NULL rule.

### Common mistake and fix
- Mistake: Dividing gross revenue by number of joined order lines.
- Fix: Use a denominator at completed order grain; verify the inclusion criteria.

### Edge cases
- Taxes, discounts, returns and refunds may change real revenue rules; bundled data does not model them.
- No completed orders means denominator zero, so AOV is unavailable.

### Quick revision
- Separate GMV-like order value and collected cash.
- Record time basis and denominator.

### Dialect notes (reference only outside SQLite)
- **sqlite:** SQLite accepts CTE and null-safe ratio.
- **postgresql:** Use numeric money modeling and explicit date filters.
- **mysql:** Use DECIMAL arithmetic for financial quantities.
- **sqlserver:** Use appropriate DECIMAL precision and NULLIF in ratios.

### Retrieval check
Try without looking: When AOV is gross completed-order value divided by completed order count, should payment attempt rows be its denominator?

A. Yes, all attempts
B. No, completed unique orders
C. Only failed attempts
D. Use distinct cities

Answer: B. The denominator is eligible orders, not payment attempts.

## 10-2 • Cohorts, activation and retention

### Outcomes
- Form signup cohorts
- Measure activation at customer grain
- Compute a day-window retention rate including inactive users

**Prerequisite:** 10-1

### Keyword walkthrough
- **CTE cohort:** includes mature signups
- **strftime:** derives signup month
- **date('+2 days'):** identifies exact retention day
- **DISTINCT:** deduplicates active customers
- **LEFT JOIN:** keeps non-active customers

### Key concepts
- **Cohort definition:** A signup cohort groups users by registration date or month. Day-7 retention asks what fraction of a cohort had qualifying activity seven days after signup. Define day indexing (signup day is day 0), activity events and observation cutoff.
- **Counting and censoring:** Count each user once per offset even if multiple events occur. Exclude cohorts that have not yet had a full chance to reach day 7, or label them immature. A zero retention numerator on an observed mature cohort is meaningful; unavailable observation is not zero.
- **Compute:** Build cohort membership first, then activity flags at user grain, then aggregate. Left join flags to membership so non-active users remain in denominator.

### Worked business question
Measure day-2 activity by signup month for users observable through 31 March.

```sql
WITH cohort AS (SELECT customer_id,signup_date,strftime('%Y-%m',signup_date) AS month FROM customers WHERE signup_date<='2026-03-29'), active AS (SELECT DISTINCT c.customer_id FROM cohort c JOIN events e ON e.customer_id=c.customer_id AND e.event_date=date(c.signup_date,'+2 days')) SELECT c.month,COUNT(*) AS registered,COUNT(a.customer_id) AS day2_active,ROUND(100.0*COUNT(a.customer_id)/NULLIF(COUNT(*),0),2) AS retention_pct FROM cohort c LEFT JOIN active a ON a.customer_id=c.customer_id GROUP BY c.month ORDER BY c.month;
```

The fixed cutoff allows every selected user to have a day-2 observation. The flag CTE deduplicates events per user.

### Alternative approach

```sql
WITH per_customer AS (SELECT customer_id,strftime('%Y-%m',signup_date) AS month,CASE WHEN EXISTS(SELECT 1 FROM events e WHERE e.customer_id=c.customer_id AND e.event_date=date(c.signup_date,'+2 days')) THEN 1 ELSE 0 END AS seen_day2 FROM customers c WHERE signup_date<='2026-03-29') SELECT month,COUNT(*) AS registered,SUM(seen_day2) AS day2_active,ROUND(100.0*SUM(seen_day2)/NULLIF(COUNT(*),0),2) AS retention_pct FROM per_customer GROUP BY month ORDER BY month;
```

Create one retained/not-retained flag per mature signup using EXISTS. Multiple same-day events still count once. Aggregate flags only after that grain is guaranteed.

### Common mistake and fix
- Mistake: Calculating retention as event rows divided by registered users.
- Fix: Deduplicate qualifying activity to unique users per offset; keep non-active cohort members.

### Edge cases
- Recent users may not be observable for the full retention interval.
- Retained population depends on qualifying event definition.

### Quick revision
- Define day offsets, activity and maturity.
- Count distinct people, not event rows.

### Dialect notes (reference only outside SQLite)
- **sqlite:** date(signup_date,'+2 days') and strftime for ISO strings.
- **postgresql:** Use signup_date + INTERVAL '2 day' and date_trunc.
- **mysql:** Use DATE_ADD(signup_date, INTERVAL 2 DAY) and DATE_FORMAT.
- **sqlserver:** Use DATEADD(day,2,signup_date) and appropriate month bucketing.

### Retrieval check
Try without looking: A user generated five events on day 2. How many retained users does that contribute?

A. 5
B. 0
C. 2
D. 1

Answer: D. User-level retention counts one qualifying person per cohort offset.

## 10-3 • Conversion funnels and attribution

### Outcomes
- Construct ordered funnel stages
- Separate eligibility from conversion
- Report stage counts and rate with explicit rules

**Prerequisite:** 10-2

### Keyword walkthrough
- **MIN:** identifies first eligible event date
- **LEFT JOIN:** retains all signups
- **event_date>=prior stage:** enforces day-level sequence
- **COUNT(column):** counts customers reaching stage

### Key concepts
- **Specify funnel sequence:** Signup → product view → add to cart → purchase should use the same customer population and define chronological eligibility. A purchase event earlier than the tracked view is not evidence of progression through that view.
- **Event ordering:** The dataset has date only, so same-day event order cannot generally be established from the date. Use event timestamps or a reliable event sequence for strict funnels. For this lab we use nondecreasing dates and document this limitation.
- **Build per-user flags:** Derive first eligible view after signup, then cart after that view, then purchase after that cart. Keep one row per signup and aggregate each stage. Nested conversions should not increase across stages.

### Worked business question
Compute signup→view→cart funnel with date-level ordering.

```sql
WITH v AS (SELECT c.customer_id,MIN(e.event_date) AS first_view FROM customers c LEFT JOIN events e ON e.customer_id=c.customer_id AND e.event_type='product_view' AND e.event_date>=c.signup_date GROUP BY c.customer_id), k AS (SELECT v.customer_id,v.first_view,MIN(e.event_date) AS first_cart FROM v LEFT JOIN events e ON e.customer_id=v.customer_id AND e.event_type='add_to_cart' AND e.event_date>=v.first_view GROUP BY v.customer_id,v.first_view) SELECT COUNT(*) AS signups,COUNT(first_view) AS viewed,COUNT(first_cart) AS carted FROM k;
```

Left joined stage summaries retain every signup. Cart only counts after an eligible view on the same or a later day.

### Alternative approach

```sql
WITH views AS (SELECT c.customer_id,(SELECT MIN(e.event_date) FROM events e WHERE e.customer_id=c.customer_id AND e.event_type='product_view' AND e.event_date>=c.signup_date) AS first_view FROM customers c), stages AS (SELECT customer_id,first_view,(SELECT MIN(e.event_date) FROM events e WHERE e.customer_id=v.customer_id AND e.event_type='add_to_cart' AND e.event_date>=v.first_view) AS first_cart FROM views v) SELECT COUNT(*) AS signups,COUNT(first_view) AS viewed,COUNT(first_cart) AS carted FROM stages;
```

Use scalar lookups for each sequential funnel stage. This keeps one row per user and preserves chronological rules. With daily granularity, same-day order is unknown; event timestamps are needed for strict order.

### Common mistake and fix
- Mistake: Counting all purchasers and all viewers independently and calling the ratio funnel conversion.
- Fix: Use stage-ordered user-level eligibility from one anchor cohort.

### Edge cases
- Date-only records cannot prove within-day order.
- Users may repeat stages; choose first eligible event or another documented attribution rule.

### Quick revision
- Enforce stage eligibility and ordering.
- Check counts are monotone across nested stages.

### Dialect notes (reference only outside SQLite)
- **sqlite:** MIN, LEFT JOIN and CTEs work with ISO date text.
- **postgresql:** Use timestamps and timezone-aware event cutoffs.
- **mysql:** Use DATETIME/TIMESTAMP with documented timezone semantics.
- **sqlserver:** Use datetime2/datetimeoffset as appropriate for chronological event observations.

### Retrieval check
Try without looking: Which is a necessary property of a strictly nested by-user signup→view→cart funnel?

A. Cart count exceeds signup count
B. View count counts events, not users
C. Carted users cannot exceed viewed users
D. All stages must be equal

Answer: C. Each carted user must satisfy the earlier stage conditions.

## 10-4 • Time-based revenue and reconciliation

### Outcomes
- Separate transaction date from order date
- Build daily or monthly payment summaries
- Reconcile one-to-many relationships

**Prerequisite:** 10-3

### Keyword walkthrough
- **SUM:** aggregates each child relation separately
- **COALESCE:** reports missing successful collection as zero
- **ABS:** gives magnitude of reconciliation discrepancy
- **OR gross IS NULL:** flags missing line data

### Key concepts
- **Time basis matters:** An order occurs on order_date, payment succeeds on paid_date. Cash collected in January may correspond to December orders. Reporting gross order value and cash by their own date axes is valid but does not imply equality.
- **Reconciliation grain:** For an order-level investigation, independently aggregate historical line value and successful payment attempts by order_id. Compare amounts and identify non-payment, partial collection, overcollection or data gaps for review.
- **Metric governance:** Payment status codes, refunds and taxes matter, but the training dataset includes only success/failed attempts. Label limitations and avoid calling differences accounting errors without business evidence.

### Worked business question
Show completed orders whose gross and successful collection disagree.

```sql
WITH g AS (SELECT order_id,SUM(quantity*unit_price) AS gross FROM order_items GROUP BY order_id), p AS (SELECT order_id,SUM(amount) AS paid FROM payments WHERE status='success' GROUP BY order_id) SELECT o.order_id,g.gross,COALESCE(p.paid,0) AS collected,ROUND(g.gross-COALESCE(p.paid,0),2) AS difference FROM orders o LEFT JOIN g ON g.order_id=o.order_id LEFT JOIN p ON p.order_id=o.order_id WHERE o.status='completed' AND (g.gross IS NULL OR ABS(g.gross-COALESCE(p.paid,0))>0.005) ORDER BY o.order_id;
```

An empty exception report is valid. The explicit threshold is a training rounding tolerance; real finance uses agreed precision rules.

### Alternative approach

```sql
WITH per_order AS (SELECT o.order_id,(SELECT SUM(quantity*unit_price) FROM order_items i WHERE i.order_id=o.order_id) AS gross,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.order_id=o.order_id AND p.status='success'),0) AS collected FROM orders o WHERE o.status='completed') SELECT order_id,gross,collected,ROUND(gross-collected,2) AS difference FROM per_order WHERE gross IS NULL OR ABS(gross-collected)>0.005 ORDER BY order_id;
```

Calculate gross and successful collections separately per eligible order, then filter anomalies. The tolerance and NULL rule match the original; investigate payment timing and refund rules in production.

### Common mistake and fix
- Mistake: Joining raw line and payment attempt records and summing both.
- Fix: Aggregate each child at order grain and compare independent totals.

### Edge cases
- Missing gross is unknown, not necessarily zero.
- Different collection and order dates cause timing differences in periodic reports.

### Quick revision
- Reconcile at comparable business grain.
- Flag exceptions rather than inventing their causes.

### Dialect notes (reference only outside SQLite)
- **sqlite:** ROUND and ABS supported; keep currency precision in mind.
- **postgresql:** NUMERIC/DECIMAL and explicit period buckets recommended.
- **mysql:** DECIMAL and DATE_FORMAT/DATE_ADD available.
- **sqlserver:** DECIMAL and appropriate calendar functions; reconcile by stable IDs.

### Retrieval check
Try without looking: An order placed March 31 is paid April 1. Can March order value and March collections differ legitimately?

A. No
B. Yes, the date bases differ
C. Only with duplicate rows
D. It means the database failed

Answer: B. Ordering and collection measure different business events and periods.

## Unit glossary

- **AOV:** Average order value over a defined eligible order population.
- **Metric contract:** Definition of source, grain, eligibility, formula, time and null handling.
- **Cohort:** Population grouped by a common start event or period.
- **Right censoring:** Observation ends before a member has a full opportunity to experience the measured event.
- **Funnel:** Ordered sequence of stages measured on a consistent population.
- **Attribution:** Rule assigning an action to a preceding event or source.
- **Collections:** Eligible successful cash/payment observations under a specified time basis.
- **Reconciliation:** Comparison of independently calculated figures and documented differences.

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
