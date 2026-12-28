# SQL dialect translation companion

## Choose the right database first

The Academy uses the bundled SQLite engine. Its examples execute in your browser against fictional data. PostgreSQL, MySQL and Microsoft SQL Server are separate systems. The translations here are reading guidance, not a claim that we ran them against those engines.

The sample schema uses ISO date strings (YYYY-MM-DD) in SQLite; use proper DATE columns in the target database. Review your engine version, collation, timezone, identifier quoting, numeric precision and NULL behavior before changing the syntax. Use a database you are authorized to query.

## Common translations

| Task | SQLite | PostgreSQL | MySQL 8.4 | SQL Server |
|---|---|---|---|---|
| First 5 rows with stable key | ORDER BY id LIMIT 5 | ORDER BY id LIMIT 5 | ORDER BY id LIMIT 5 | SELECT TOP (5) ... ORDER BY id |
| Skip 3, next 5 rows | ORDER BY id LIMIT 5 OFFSET 3 | ORDER BY id LIMIT 5 OFFSET 3 | ORDER BY id LIMIT 5 OFFSET 3 | ORDER BY id OFFSET 3 ROWS FETCH NEXT 5 ROWS ONLY |
| Date plus 2 days | date(d,'+2 days') | d + 2 (DATE) | DATE_ADD(d,INTERVAL 2 DAY) | DATEADD(day,2,d) |
| Calendar-day difference | JULIANDAY(end_d)-JULIANDAY(start_d) | end_d-start_d (DATE) | DATEDIFF(end_d,start_d) | DATEDIFF(day,start_d,end_d) |
| YYYY-MM month label | STRFTIME('%Y-%m',d) | TO_CHAR(d,'YYYY-MM') | DATE_FORMAT(d,'%Y-%m') | CONVERT(char(7),d,120) |
| Null replacement | COALESCE(x,0) | COALESCE(x,0) | COALESCE(x,0) | COALESCE(x,0) |
| Divide safely | 1.0*n/NULLIF(d,0) | 1.0*n/NULLIF(d,0) | 1.0*n/NULLIF(d,0) | 1.0*n/NULLIF(d,0) |

Date difference expressions in the table are intended for calendar DATE values, not arbitrary timestamps. SQL Server DATEDIFF counts requested datepart boundaries, so a brief duration crossing midnight can count as one day. Calendar comparisons require a defined timezone. For money, choose decimal precision appropriate to your business; multiplying by 1.0 is a teaching shorthand, not a universal precision strategy.

## Example 1 — page two of products

**Question:** Sort by price descending, then by the unique product ID for deterministic ties. Skip the first 3 records and return the next 3.

SQLite, PostgreSQL and MySQL:

```sql
SELECT product_id, name, price
FROM products
ORDER BY price DESC, product_id
LIMIT 3 OFFSET 3;
```

SQL Server:

```sql
SELECT product_id, name, price
FROM products
ORDER BY price DESC, product_id
OFFSET 3 ROWS FETCH NEXT 3 ROWS ONLY;
```

NULL sort placement differs among engines. To retain unknown prices as last in every engine, add an explicit CASE WHEN price IS NULL THEN 1 ELSE 0 END as the first sort key.

## Example 2 — retention-day eligibility

Compare exactly two days after the signup date. For canonical date columns, use these conditions:

```sql
-- SQLite
e.event_date = date(c.signup_date, '+2 days')
-- PostgreSQL (DATE fields)
e.event_date = c.signup_date + 2
-- MySQL (DATE fields)
e.event_date = DATE_ADD(c.signup_date, INTERVAL 2 DAY)
-- SQL Server (DATE fields)
e.event_date = DATEADD(day, 2, c.signup_date)
```

If fields contain timestamps, decide the timezone and use half-open period boundaries instead of equating timestamps with calendar dates. Then build one flag per customer, preserve customers with no matching activity, and divide by eligible registration count.

## Example 3 — monthly report labels

SQLite:

```sql
SELECT STRFTIME('%Y-%m',signup_date) AS signup_month, COUNT(*) AS signups
FROM customers
GROUP BY STRFTIME('%Y-%m',signup_date)
ORDER BY signup_month;
```

PostgreSQL (DATE fields):

```sql
SELECT TO_CHAR(signup_date,'YYYY-MM') AS signup_month, COUNT(*) AS signups
FROM customers
GROUP BY TO_CHAR(signup_date,'YYYY-MM')
ORDER BY signup_month;
```

MySQL:

```sql
SELECT DATE_FORMAT(signup_date,'%Y-%m') AS signup_month, COUNT(*) AS signups
FROM customers
GROUP BY DATE_FORMAT(signup_date,'%Y-%m')
ORDER BY signup_month;
```

SQL Server:

```sql
SELECT CONVERT(char(7),signup_date,120) AS signup_month, COUNT(*) AS signups
FROM customers
GROUP BY CONVERT(char(7),signup_date,120)
ORDER BY signup_month;
```

Treat these labels as display strings, not date types. Use a real date grain for filtering or calculating intervals in production.

## Before shipping a port

1. Match the table schema, actual types, uniqueness and timezone.
2. Verify expected row grain and column names.
3. Run equivalent examples on both engines using synthetic data:
   - NULL geography/salary, empty eligible population, duplicate child records;
   - tied sorting keys, missing relationships and partial payments;
   - period boundary dates and timestamp records around midnight.
4. Compare identical row multisets including duplicate counts and nulls; when order is significant, compare ordered rows using a unique tie-break.
5. Inspect query plans independently. A successful query or a similar plan is not proof of equal performance.
6. Never execute the DDL or update examples on production tables without approval, a reviewed transaction and rollback strategy.

## Official documentation

- [SQLite SELECT statement](https://www.sqlite.org/lang_select.html)
- [SQLite date/time functions](https://www.sqlite.org/lang_datefunc.html)
- [PostgreSQL SELECT](https://www.postgresql.org/docs/current/sql-select.html)
- [PostgreSQL date/time functions](https://www.postgresql.org/docs/current/functions-datetime.html)
- [PostgreSQL formatting functions](https://www.postgresql.org/docs/current/functions-formatting.html)
- [MySQL date/time functions](https://dev.mysql.com/doc/refman/8.4/en/date-and-time-functions.html)
- [MySQL SELECT](https://dev.mysql.com/doc/refman/8.4/en/select.html)
- [SQL Server ORDER BY](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-order-by-clause-transact-sql)
- [SQL Server DATEDIFF](https://learn.microsoft.com/en-us/sql/t-sql/functions/datediff-transact-sql)
- [SQL Server DATEADD](https://learn.microsoft.com/en-us/sql/t-sql/functions/dateadd-transact-sql)
- [SQL Server CAST and CONVERT](https://learn.microsoft.com/en-us/sql/t-sql/functions/cast-and-convert-transact-sql)
