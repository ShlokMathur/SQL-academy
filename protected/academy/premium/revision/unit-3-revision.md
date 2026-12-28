# SQL Academy • Unit 3: Transforming data with expressions and functions

**Focus:** Build calculated columns, classify records with CASE, clean text, work with dates and handle missing values safely.

**Suggested study time:** 240 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 3-1 • Arithmetic, computed columns and rounding

### Outcomes
- Build numeric expressions
- Use parentheses for calculation order
- Understand integer division and rounding

**Prerequisite:** 2-4

### Keyword walkthrough
- ***:** multiplies quantity by historical line price
- **ROUND:** rounds the fee for reporting
- **JOIN ON:** connects records using order key
- **WHERE:** limits to eligible orders

### Key concepts
- **Define units:** A unit price is currency per item; multiplying by quantity gives currency per order line. Adding price to quantity is dimensionally meaningless. State the intended output and denominator before writing arithmetic.
- **Expression order:** FROM establishes rows; SELECT evaluates multiplication before addition unless parentheses change it. In SQLite, division of integer inputs truncates toward zero; promote a numeric operand before dividing.
- **Round at presentation:** Compute using full precision, then round the business result. Rounding every intermediate line can alter sums; use currency storage conventions and documented rules for financial reporting.

### Worked business question
Inspect historical revenue and a hypothetical 5% fee for completed-order lines.

```sql
SELECT i.order_id,i.product_id,i.quantity*i.unit_price AS gross,ROUND(i.quantity*i.unit_price*0.05,2) AS line_fee FROM order_items i JOIN orders o ON o.order_id=i.order_id WHERE o.status='completed' ORDER BY i.order_id,i.product_id;
```

Historical unit_price rather than the current catalogue price reflects the transaction. Each result remains at order-line grain.

### Alternative approach

```sql
WITH lines AS (SELECT i.order_id,i.product_id,i.quantity*i.unit_price AS gross FROM order_items i WHERE EXISTS(SELECT 1 FROM orders o WHERE o.order_id=i.order_id AND o.status='completed')) SELECT order_id,product_id,gross,ROUND(gross*0.05,2) AS line_fee FROM lines ORDER BY order_id,product_id;
```

Filter by EXISTS and compute the gross once in a CTE. The order key is unique, so the original inner join has the same multiplicity as this existence check.

### Common mistake and fix
- Mistake: Calculating integer ratios, such as 1/4, then multiplying by 100.
- Fix: Use 100.0*numerator / NULLIF(denominator,0) or an appropriate decimal CAST.

### Edge cases
- Zero denominator needs explicit treatment.
- Real floating-point currency calculations may accumulate error; use fixed decimals/integer minor units in production.

### Quick revision
- Check numerator and denominator units.
- Round at the stage your accounting rule requires.

### Dialect notes (reference only outside SQLite)
- **sqlite:** 1/4 returns 0 with integer operands; 1.0/4 returns 0.25.
- **postgresql:** Integer division truncates; numeric casts preserve decimal precision.
- **mysql:** / normally performs division; DIV is integer division.
- **sqlserver:** Integer / integer truncates; cast to decimal first.

### Retrieval check
Try without looking: Which ratio expression safely returns a decimal percentage when denominator may be zero?

A. n/d*100
B. 100*n/0
C. 100.0*n/NULLIF(d,0)
D. ROUND(n,2)/d

Answer: C. A real/decimal operand avoids integer truncation; NULLIF prevents divide by zero.

## 3-2 • CASE: create business categories

### Outcomes
- Write searched CASE expressions
- Understand first-match behavior
- Create clear and exhaustive classifications

**Prerequisite:** 3-1

### Keyword walkthrough
- **CASE:** opens a conditional expression
- **WHEN:** evaluates each condition in order
- **THEN:** returns a label
- **ELSE:** returns fallback
- **END:** closes CASE

### Key concepts
- **Boundary table:** Before a CASE expression, list each segment and boundary. If budget <500, standard <2000 and premium otherwise, the classification for exactly 500 is standard, not budget. Include an explicit Unknown segment if NULL is possible.
- **First matching condition:** CASE tests WHEN branches in order and returns the first true value. Write more specific branches before broader ones. A condition that evaluates unknown is not true.
- **Check coverage:** Use a small boundary dataset containing 499,500,1999,2000 and NULL. Count rows per category and reconcile the total to source grain.

### Worked business question
Classify employee salary bands for a compensation dashboard, not individual performance.

```sql
SELECT employee_id,department,salary,CASE WHEN salary IS NULL THEN 'Unknown' WHEN salary<60000 THEN 'Below 60k' WHEN salary<90000 THEN '60k–89,999' ELSE '90k+' END AS salary_band FROM employees ORDER BY employee_id;
```

The first-matching order produces mutually exclusive bands. The labels describe ranges, not judgment about employees.

### Alternative approach

```sql
SELECT employee_id,department,salary,'Unknown' AS salary_band FROM employees WHERE salary IS NULL UNION ALL SELECT employee_id,department,salary,'Below 60k' FROM employees WHERE salary<60000 UNION ALL SELECT employee_id,department,salary,'60k–89,999' FROM employees WHERE salary>=60000 AND salary<90000 UNION ALL SELECT employee_id,department,salary,'90k+' FROM employees WHERE salary>=90000 ORDER BY employee_id;
```

Four mutually exclusive filters reproduce CASE bands. UNION ALL avoids unnecessary deduplication. CASE is usually clearer when bands are columns of the same row.

### Common mistake and fix
- Mistake: Putting WHEN salary<90000 before WHEN salary<60000.
- Fix: Write the narrower threshold first or use non-overlapping explicit bounds.

### Edge cases
- ELSE omitted yields NULL when no branch matches.
- Use consistent result types; mixing numeric and text branches can confuse downstream tools.

### Quick revision
- Test exact thresholds and NULL.
- Keep categories mutually exclusive and readable.

### Dialect notes (reference only outside SQLite)
- **sqlite:** Searched and simple CASE supported; dynamic result types.
- **postgresql:** CASE result branches must resolve to compatible types.
- **mysql:** CASE supported with result type aggregation rules.
- **sqlserver:** CASE supported; type precedence can force implicit conversions.

### Retrieval check
Try without looking: With WHEN price<1000 THEN low followed by WHEN price<500 THEN very low, what happens at price 300?

A. very low
B. low
C. Both
D. NULL

Answer: B. The first true branch wins, so the broader condition masks the narrower one.

## 3-3 • Text cleaning and string functions

### Outcomes
- Use LENGTH, TRIM, LOWER and UPPER
- Extract pieces of strings
- Combine labels safely

**Prerequisite:** 3-2

### Keyword walkthrough
- **TRIM:** removes surrounding spaces by default
- **UPPER:** normalizes letter case
- **LENGTH:** counts the characters in SQLite text
- **AS:** names a computed field

### Key concepts
- **Separate raw from cleaned:** A city name can arrive with leading spaces, inconsistent capitalization or alternative spellings. Create a normalized reporting field but keep the raw input. Cleaning text is not the same as resolving semantic aliases such as Bangalore/Bengaluru.
- **Function composition:** Work from the inside outward: TRIM removes surrounding spaces, then LOWER or UPPER normalizes case. NULL propagates through most text functions. Check whether empty and null should be treated alike.
- **Quality validation:** Calculate distinct raw and canonical labels and inspect unexpected changes. Do not blindly transform identifiers where character case is part of identity.

### Worked business question
Review original and normalized department labels and their lengths.

```sql
SELECT employee_id,department,UPPER(TRIM(department)) AS normalized_department,LENGTH(department) AS raw_chars,LENGTH(TRIM(department)) AS cleaned_chars FROM employees ORDER BY employee_id;
```

The paired output preserves source evidence and makes length changes visible. No source records are modified.

### Alternative approach

```sql
WITH cleaned AS (SELECT employee_id,department,TRIM(department) AS trimmed FROM employees) SELECT employee_id,department,UPPER(trimmed) AS normalized_department,LENGTH(department) AS raw_chars,LENGTH(trimmed) AS cleaned_chars FROM cleaned ORDER BY employee_id;
```

Name the trimmed value before using it in display and quality-check expressions. The CTE avoids repeating the cleaning expression in your written query; it does not guarantee one physical evaluation.

### Common mistake and fix
- Mistake: Overwriting the source during exploratory cleaning.
- Fix: Use calculated columns or a reproducible transformation layer. Store a mapping table for business aliases.

### Edge cases
- TRIM without arguments usually removes ordinary spaces, not all Unicode whitespace.
- Character count and byte count differ for multibyte text.

### Quick revision
- Keep both original and normalized values.
- Inspect NULL, empty and whitespace-only records.

### Dialect notes (reference only outside SQLite)
- **sqlite:** LENGTH counts Unicode code points for text; substr and || concatenate.
- **postgresql:** CHAR_LENGTH counts characters; substring and || available.
- **mysql:** CHAR_LENGTH counts characters, LENGTH bytes; use CONCAT for joining strings.
- **sqlserver:** LEN excludes trailing spaces; DATALENGTH measures bytes; CONCAT or + with NULL considerations.

### Retrieval check
Try without looking: The raw city value has leading/trailing spaces. Which expression creates a cleaned uppercase comparison label?

A. UPPER(TRIM(city))
B. TRIM(NULL)
C. city+city
D. COUNT(city)

Answer: A. Trim first, then normalize case. The original column remains available.

## 3-4 • Dates, COALESCE, NULLIF and robust output

### Outcomes
- Extract ISO calendar parts
- Calculate day differences
- Distinguish missing values and default values

**Prerequisite:** 3-3

### Keyword walkthrough
- **JULIANDAY:** represents date/time numerically in SQLite
- **CAST AS INTEGER:** converts numeric day difference
- **COALESCE:** returns first non-NULL argument
- **AS:** labels result columns

### Key concepts
- **Calendar grain:** Use a specified date field: order_date describes ordering, paid_date describes a cash event. A monthly report may legitimately disagree depending on that choice. Store timestamps in a documented timezone and derive business dates intentionally.
- **Safe fallback:** COALESCE chooses the first non-null argument. Fill missing revenue with zero only after confirming absence rather than unknown. NULLIF can protect tricky ratios by turning a zero denominator into null.
- **Execution:** FROM and WHERE choose rows, SELECT applies dates and fallback functions, and GROUP BY (in later lessons) uses the chosen business period. Test end-of-month, leap day and missing dates.

### Worked business question
How old was each account on 31 March 2026, measured in whole days?

```sql
SELECT customer_id,signup_date,CAST(JULIANDAY('2026-03-31')-JULIANDAY(signup_date) AS INTEGER) AS account_age_days,COALESCE(city,'Unknown') AS reporting_city FROM customers ORDER BY customer_id;
```

For date-only inputs, the Julian-day difference is whole days. The explicit cutoff makes this report reproducible and the fallback category leaves the raw data unchanged.

### Alternative approach

```sql
SELECT customer_id,signup_date,CAST((STRFTIME('%s','2026-03-31')-STRFTIME('%s',signup_date))/86400 AS INTEGER) AS account_age_days,CASE WHEN city IS NULL THEN 'Unknown' ELSE city END AS reporting_city FROM customers ORDER BY customer_id;
```

Convert dates to Unix seconds and divide by 86400. This matches calendar-date inputs at UTC midnight, not all local-time intervals or fractional times. CASE provides the same missing-city fallback as COALESCE.

### Common mistake and fix
- Mistake: Using CURRENT_DATE for a historical report that should be reproducible.
- Fix: Parameterize a fixed reporting cutoff; document timezone and inclusive boundaries.

### Edge cases
- Negative age indicates a signup after the cutoff; do not discard without checking eligibility.
- NULL signup dates produce NULL age.

### Quick revision
- Choose transaction date vs payment date consciously.
- Test month boundaries and safe fallback behavior.

### Dialect notes (reference only outside SQLite)
- **sqlite:** strftime, date modifiers and julianday operate on supported date representations.
- **postgresql:** date arithmetic with interval; subtract DATE values to get days; date_trunc for buckets.
- **mysql:** DATEDIFF(end,start) returns day difference; DATE_FORMAT for month labels.
- **sqlserver:** DATEDIFF(day,start,end) counts day boundaries, not always elapsed 24-hour periods.

### Retrieval check
Try without looking: What does COALESCE(NULL,0,7) return?

A. NULL
B. 7
C. 0
D. An error

Answer: C. Zero is non-null, so it is selected before 7.

## Unit glossary

- **Unit of measure:** Physical or business dimension of a quantity.
- **Precision:** Number of significant digits retained in a calculation.
- **Searched CASE:** Conditional expression whose WHEN clauses are predicates.
- **Exhaustive classification:** Every eligible row receives a defined category.
- **Canonical value:** Standardized representation used for comparison or reporting.
- **Data lineage:** Traceable relationship between source and transformed values.
- **Reporting cutoff:** Date/time used to determine eligible records.
- **COALESCE:** Returns first non-null value among its arguments.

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
