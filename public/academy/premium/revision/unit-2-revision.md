# SQL Academy • Unit 2: Filtering, sorting & finding relevant records

**Focus:** Turn raw data into targeted results using WHERE, Boolean logic, lists, ranges, pattern matching, NULL checks and deterministic ranking.

**Suggested study time:** 220 minutes before independent practice.

## How to revise
1. Read each lesson’s objective and keyword meanings.
2. Cover the sample code and solve the business question independently.
3. Run both approaches in SQL Academy’s SQLite IDE, compare rows, and explain the key assumption.
4. Repeat the unit assessment without copying a worked answer.

The runnable queries target the fictional Academy database in SQLite. They are not production data or portable SQL guarantees.

## 2-1 • WHERE: compare and filter rows

### Outcomes
- Choose rows using WHERE
- Use comparison operators
- Distinguish row filters from selected columns

**Prerequisite:** 1-4

### Keyword walkthrough
- **WHERE:** keeps matching rows
- **=:** tests exact equality
- **>=:** includes lower boundary
- **<:** excludes next period
- **AND:** requires all conditions

### Key concepts
- **Define eligible rows:** Suppose audit wants completed orders after January 15 inclusive. Document that boundary and eligible status. Do not confuse the selected output columns with filters; a filter field need not be displayed.
- **Predicate and result:** FROM produces source rows; WHERE tests each row and retains only TRUE. SELECT then creates output fields. Rows evaluating FALSE or UNKNOWN are both excluded.
- **Investigate discrepancies:** Run the query first without a date filter, then add each condition and compare counts. A sudden drop often exposes mismatched types or a missing category.

### Worked business question
List January completed orders on or after the 15th, excluding February.

```sql
SELECT order_id,order_date,status FROM orders WHERE status='completed' AND order_date >= '2026-01-15' AND order_date < '2026-02-01' ORDER BY order_date,order_id;
```

A half-open date interval captures the desired time without accidentally including February 1.

### Alternative approach

```sql
SELECT order_id,order_date,status FROM orders WHERE status IN ('completed') AND order_date BETWEEN '2026-01-15' AND '2026-01-31' ORDER BY order_date,order_id;
```

BETWEEN is inclusive. This is equivalent only because the Academy field is a calendar-date string, not a timestamp. Prefer the original half-open interval in production.

### Common mistake and fix
- Mistake: Using > instead of >= on the stated start date.
- Fix: Map “on or after” to >= and explicitly test a row at the boundary.

### Edge cases
- NULL status does not satisfy status=completed.
- Text date comparisons are reliable here because the dataset uses consistent ISO dates.

### Quick revision
- Write eligibility and date boundaries first.
- Count records after adding each condition.

### Dialect notes (reference only outside SQLite)
- **sqlite:** WHERE supports comparison operators; consistent ISO date text compares by calendar sequence.
- **postgresql:** Use typed dates, e.g. DATE literals; timestamp boundaries should specify timezone.
- **mysql:** DATE and DATETIME types available; avoid implicit type conversion.
- **sqlserver:** Use typed dates or unambiguous YYYYMMDD literals where session formats matter.

### Retrieval check
Try without looking: A request means February 1 inclusive up to March 1 exclusive. Which predicate is correct?

A. d > February 1 AND d <= March 1
B. d >= February 1 AND d < March 1
C. d = February 1 OR d = March 1
D. d BETWEEN March 1 AND February 1

Answer: B. The start is included and end is excluded.

## 2-2 • AND, OR, NOT, IN and BETWEEN

### Outcomes
- Combine multiple conditions
- Use parentheses to control logic
- Apply lists and inclusive ranges

**Prerequisite:** 2-1

### Keyword walkthrough
- **IN:** tests membership in a list
- **AND:** combines required conditions
- **OR:** accepts either condition
- **Parentheses:** determine which comparison binds
- **ORDER BY:** sorts qualifying values

### Key concepts
- **Translate prose into groups:** If marketing needs accounts in Delhi or Mumbai that also signed up in January, treat the location decision as one group and the date as another. Use a truth table mentally: a Delhi account in March should fail.
- **Evaluation:** NOT is generally tighter than AND, which is tighter than OR. Parentheses make intent robust and understandable. IN expresses several equalities on one field; BETWEEN includes both endpoints and is appropriate only when that matches the business requirement.
- **Test the negation:** Check a qualifying record, a record satisfying only one part, a record satisfying neither, and a missing-value record. NOT does not turn an unknown condition into TRUE.

### Worked business question
Find January signups in either Delhi or Mumbai.

```sql
SELECT customer_id,city,signup_date FROM customers WHERE city IN ('Delhi','Mumbai') AND signup_date >= '2026-01-01' AND signup_date < '2026-02-01' ORDER BY signup_date,customer_id;
```

IN is a compact OR group on one expression, and the AND requires the January condition for every location.

### Alternative approach

```sql
SELECT customer_id,city,signup_date FROM customers WHERE (city='Delhi' OR city='Mumbai') AND signup_date BETWEEN '2026-01-01' AND '2026-01-31' ORDER BY signup_date,customer_id;
```

Expand IN into an OR expression; parentheses matter. Inclusive BETWEEN is safe here only because signup_date stores dates without times.

### Common mistake and fix
- Mistake: Writing city=Delhi OR city=Mumbai AND date_filter.
- Fix: Use city IN (...) AND date_filter or parentheses around the OR conditions.

### Edge cases
- BETWEEN includes upper boundary; timestamp reports may need < next day.
- NOT IN with a NULL candidate can exclude rows unexpectedly.

### Quick revision
- Group independent decisions with parentheses.
- Exercise boundaries, unknowns and false positives.

### Dialect notes (reference only outside SQLite)
- **sqlite:** IN lists and BETWEEN supported; consider IS NULL separately.
- **postgresql:** Same logical grouping; IN subquery and ANY are distinct constructs.
- **mysql:** Same grouping; implicit conversions may surprise mixed numeric/text inputs.
- **sqlserver:** Same grouping; use explicit parentheses and type-compatible values.

### Retrieval check
Try without looking: A row having city Delhi but signup date in March must be excluded from a January-only Delhi/Mumbai report. What is essential?

A. AND binds every city branch through IN or parentheses
B. Use OR between city and date
C. Remove WHERE
D. Use LIMIT 1

Answer: A. Every accepted city must also meet the date predicate.

## 2-3 • NULL-aware filtering and LIKE patterns

### Outcomes
- Find missing values with IS NULL
- Understand three-valued logic
- Match text patterns using LIKE

**Prerequisite:** 2-2

### Keyword walkthrough
- **LIKE:** matches a text pattern
- **%:** matches zero or more characters
- **IS NULL:** tests missingness
- **OR:** accepts either criterion

### Key concepts
- **Unknown conditions:** WHERE city <> Delhi excludes NULL city because comparison is unknown. Explicitly choose whether unknown cities belong in the report. A missing-value category is often more transparent than replacing data.
- **Pattern language:** % matches zero or more characters; _ matches one. A starts-with pattern and contains pattern have different business meanings. Literal wildcard searches require an explicit escape character where supported.
- **Validate text trends:** Case handling depends on collation, locale and engine. If the report uses normalization, include that rule in your metric definition. Compare original values to cleaned values before aggressive transformations.

### Worked business question
Find customer names beginning with A or record missing cities for cleanup.

```sql
SELECT customer_id,name,city FROM customers WHERE name LIKE 'A%' OR city IS NULL ORDER BY customer_id;
```

The two predicates deliberately express distinct audit reasons. Unknown city is found explicitly rather than through equality.

### Alternative approach

```sql
SELECT customer_id,name,city FROM customers WHERE customer_id IN (SELECT customer_id FROM customers WHERE name LIKE 'A%' UNION SELECT customer_id FROM customers WHERE city IS NULL) ORDER BY customer_id;
```

Find qualifying unique IDs in two separately filtered sets. UNION removes duplicates; inner IDs are non-null unique customer keys. For a larger table, compare query plans rather than assuming this is faster.

### Common mistake and fix
- Mistake: Assuming NOT LIKE will include NULL text.
- Fix: Add OR field IS NULL if unknown values should be included.

### Edge cases
- LIKE % alone matches any non-null string, including empty text.
- SQLite default LIKE is case-insensitive for ASCII; broader Unicode behavior differs.

### Quick revision
- Treat nullability as a requirement, not a surprise.
- State whether search is prefix, substring or exact.

### Dialect notes (reference only outside SQLite)
- **sqlite:** LIKE uses % and _; ASCII case-insensitive by default; ESCAPE available.
- **postgresql:** LIKE is ordinarily case-sensitive; ILIKE is PostgreSQL-specific.
- **mysql:** LIKE sensitivity depends on collation; ESCAPE supported.
- **sqlserver:** LIKE depends on collation; brackets have special pattern meaning in T-SQL.

### Retrieval check
Try without looking: If a city is NULL, what does city <> 'Delhi' evaluate to?

A. TRUE
B. FALSE
C. UNKNOWN
D. An empty string

Answer: C. Comparison to a missing value is unknown. WHERE retains only TRUE.

## 2-4 • ORDER BY, LIMIT and OFFSET

### Outcomes
- Specify sorted results
- Use multiple sort keys for ties
- Return deterministic top-N records

**Prerequisite:** 2-3

### Keyword walkthrough
- **ORDER BY:** sorts the rows
- **DESC:** highest first
- **ASC:** lowest first as tie-break
- **LIMIT:** max returned rows
- **OFFSET:** number skipped

### Key concepts
- **Sort as a contract:** A dashboard asks for top three expensive products. Price descending is the primary sort; product_id ascending breaks ties. Without a tiebreaker, different executions can select different products at the boundary.
- **Logical order:** FROM and WHERE establish eligible rows. SELECT projects fields. ORDER BY ranks the result, and LIMIT/OFFSET slices it afterward. Pagination is not a business ranking if the population changes.
- **Pagination in practice:** OFFSET is convenient for shallow browsing but can skip or repeat records as data changes. For large datasets consider keyset pagination over the ordered pair, e.g. price and product_id, while preserving a snapshot where needed.

### Worked business question
Return products ranked fourth through sixth using deterministic order.

```sql
SELECT product_id,name,price FROM products ORDER BY price DESC,product_id ASC LIMIT 3 OFFSET 3;
```

OFFSET skips exactly three rows after sorting; LIMIT returns up to three more. This is row positions, not all products tied at rank four.

### Alternative approach

```sql
WITH numbered AS (SELECT product_id,name,price,ROW_NUMBER() OVER(ORDER BY price DESC,product_id ASC) AS rn FROM products) SELECT product_id,name,price FROM numbered WHERE rn BETWEEN 4 AND 6 ORDER BY rn;
```

Number deterministic rows, then select rows four through six. This is useful when pagination logic is more complex than a simple LIMIT/OFFSET.

### Common mistake and fix
- Mistake: Sorting a subquery and assuming an outer query preserves order.
- Fix: Use explicit ORDER BY on the final result and specify deterministic tie-breaks.

### Edge cases
- A requested page can be empty without an error.
- NULL sort placement varies by database, so define placement explicitly.

### Quick revision
- Sort before slicing.
- Clarify top N rows versus top N ranks.

### Dialect notes (reference only outside SQLite)
- **sqlite:** LIMIT count OFFSET skipped; NULLS FIRST/LAST supported in current SQLite engines.
- **postgresql:** LIMIT/OFFSET supported; NULLS LAST/FIRST explicit.
- **mysql:** LIMIT count OFFSET skipped supported; use CASE for explicit NULL ordering.
- **sqlserver:** ORDER BY ... OFFSET n ROWS FETCH NEXT m ROWS ONLY or TOP(n).

### Retrieval check
Try without looking: Two products tie on price. Which ORDER BY makes a top-N list deterministic when product_id is unique?

A. ORDER BY price DESC
B. ORDER BY price DESC, product_id ASC
C. ORDER BY NULL
D. No ORDER BY

Answer: B. The unique secondary key resolves otherwise ambiguous ties.

## Unit glossary

- **Predicate:** Expression that evaluates true, false or unknown.
- **Half-open interval:** Start inclusive, end exclusive time window.
- **Boolean expression:** Combination of conditions producing truth values.
- **Operator precedence:** Rules deciding which operation binds first without parentheses.
- **Wildcard:** Character standing for a pattern of one or more characters.
- **Three-valued logic:** TRUE, FALSE and UNKNOWN evaluation used with NULL.
- **Tie-breaker:** Additional ordering field used when primary sort keys are equal.
- **Keyset pagination:** Fetching the next page using last-seen ordered values instead of an offset.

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
