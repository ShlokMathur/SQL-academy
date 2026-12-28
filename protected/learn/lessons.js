const lessons=`What happens when a user opens their profile?
Excel mein file khol ke row dhoondte ho. App mein backend database se sirf zaroori fields maangta hai. Har user ko poori file bhejne ki zaroorat nahi hai.
Database, DBMS and SQL|A database is an organized collection of facts. The software managing reads, writes and access is a DBMS. A relational DBMS such as PostgreSQL organizes facts in related tables. SQL is the language you use to ask questions. The editor is where you type them. This site runs SQLite inside your browser.
Rows, columns and storage|Think of the users table as a sheet. One row represents one account. Columns such as city describe that account. The schema defines names, types and rules. The instance is the data right now. Database engines often store rows in pages on persistent storage and keep frequently used pages in RAM. A recovery log helps restore committed work after a crash.
From tap to screen|An app sends a request to its backend. After verifying the session and checking access, the backend requests selected fields for that account. The database can use an index to locate a page. The backend returns only the allowed fields. Simultaneous edits, integrity rules and reliable recovery are reasons to use a DBMS even when a spreadsheet fits the data.
Find one account|Imagine 1,200 accounts. Filtering by city could return hundreds. Filtering by the unique ID 101 gives at most one row. Run this, then replace 101 with 102 and observe which fields change.
SELECT user_id, city, platform FROM users WHERE user_id = 101;
How would you explain SQL versus MySQL?|SQL is the language. MySQL is one database system that understands it. The same query may need different date functions in SQLite and MySQL.
#
How do you identify a record reliably?
Do logon ka naam same ho sakta hai. Jaise employee code se sahi person milta hai, waise primary key se sahi row milti hai.
Candidate and primary keys|A candidate key is a minimal set of columns that uniquely identifies a row. If both employee number and work email are guaranteed unique and present, each could qualify. Choose one as the primary key. A stable system-generated ID is useful when an email can change.
Foreign keys|A payment has its own subscription_id. Its user_id points to the account that paid. A foreign key can prevent a payment from referring to a missing customer. The same user_id can repeat across valid payments. A foreign key can allow NULL unless the column also has NOT NULL.
Composite keys and constraints|A composite key combines columns. For a daily summary, (user_id, activity_date) can be unique. For raw events the pair may repeat. UNIQUE prevents duplicate values subject to the database’s NULL rules. NOT NULL requires a value. CHECK can restrict amounts. DEFAULT supplies a value when one is omitted.
Can you use user_id alone?|A user opens the app twice and views one profile. There are three activity IDs and one user ID. This query finds repeated user/date pairs. These are valid events, not automatically duplicate data.
SELECT user_id, activity_date, COUNT(*) AS events FROM user_activity GROUP BY user_id, activity_date HAVING COUNT(*) > 1 ORDER BY events DESC LIMIT 8;
Which key would you choose for a daily active user table?|For a table with one record per active account per calendar day, use user_id and activity_date together. Confirm the time zone first. For raw event rows use an event ID.
#
Why can a join multiply your revenue?
Pehle bolo ek row kis cheez ko represent karti hai. City report ka level hai, lekin individual payment ka owner user_id se pata chalega.
Grain and cardinality|Grain means what a row represents. Cardinality can describe the relationship between tables. One account to one current settings row is one-to-one if both are unique. One account to many activity events is one-to-many. Users and interest tags can be many-to-many through a user_interests table.
How multiplication happens|SQL returns every matching pair. User 8 has four activity records and three payments. Joining these raw tables on user_id creates twelve pairs. Even a correct user ID cannot prevent multiplication when both sides have repeated IDs. Summing the joined payments would count each four times.
Choose the right level|Aggregate activity to one row per user and payments to one row per user before combining the two totals. If each table already has exactly one row per city, city is a reasonable key. Compare row counts and revenue before and after every join.
Your Pune ARPU case|Pune has 193 registered accounts and ₹73,958 in eligible revenue. A city join repeated the revenue 193 times. Dividing the inflated amount by 193 gave ₹73,958 again. The correct calculation is 73,958 ÷ 193 = ₹383.20. Compare joined rows with distinct people below.
SELECT u.city, COUNT(*) AS rows_after_join, COUNT(DISTINCT u.user_id) AS people FROM users u JOIN user_activity a ON a.user_id = u.user_id GROUP BY u.city;
Why can COUNT(DISTINCT user_id) look right while revenue is wrong?|The distinct count collapses repeated account IDs. SUM still adds every repeated payment. Fix the relationship or aggregate first. SUM(DISTINCT amount) also collapses genuine purchases with the same price.
#
Which SQL command should you use?
Sheet ka structure badalna aur kisi cell ki value update karna alag kaam hain. SQL mein bhi pehle decide karo ki data, design ya access mein kya change chahiye.
Structure and data|DDL defines objects. CREATE TABLE creates one, ALTER changes its definition and DROP removes it. DML changes records using INSERT, UPDATE and DELETE. SELECT reads data and is often taught as DQL. Classifications can vary across textbooks.
Permissions and transactions|GRANT and REVOKE manage privileges in systems that support them. BEGIN, COMMIT and ROLLBACK manage transactions. This course uses a read-only practice database for exercises. Production access should match the task.
DELETE, TRUNCATE and DROP|DELETE can target selected rows with WHERE. TRUNCATE generally empties a table while keeping its structure. DROP removes the object itself. Rollback behavior depends on the engine and transaction. SQLite has no separate TRUNCATE command. Check affected rows with a SELECT before changing real data.
Preview a change|Suppose someone wants to clean up unsuccessful payments. First count each status and discuss whether failed attempts are needed for a checkout analysis. Deleting them would erase evidence about conversion.
SELECT status, COUNT(*) AS transactions FROM subscriptions GROUP BY status;
How would you safely correct one customer’s city?|First identify a unique user ID, preview the row, use a targeted UPDATE in an appropriate transaction, check affected rows and verify the value before committing. Follow the team’s access and change process.
#
Why do WHERE and HAVING give different results?
Excel mein pehle January filter lagao, phir pivot banao, phir sirf woh cities rakho jahan 100 se zyada users hain. Yehi WHERE, GROUP BY aur HAVING ka sequence hai.
Logical order|Start with FROM and JOIN. WHERE filters input rows. GROUP BY builds groups. HAVING keeps qualifying groups. Window functions operate on the surviving rows or groups. SELECT forms the output, DISTINCT removes duplicate output rows, ORDER BY sorts, and LIMIT restricts the result. The optimizer can physically execute work differently.
Count the correct thing|COUNT(*) counts rows. COUNT(column) ignores NULLs. COUNT(DISTINCT column) counts distinct non-NULL values. SELECT DISTINCT removes duplicate output combinations after aggregation. It cannot repair a count already calculated from repeated events.
Your returning-user example|One user was active on Jan 10, Jan 13 and Jan 13. That is three events across two days. Filter dates first, then count unique dates per person. For a date range including timestamps, use a lower bound inclusive and the next period’s start exclusive.
Two levels of aggregation|The inner query returns one row per user with at least three active dates in days 0–6. The outer query counts those rows by platform. The days can be separated. In this dataset expect Android 327 and iOS 154.
WITH qualified AS (SELECT u.platform, u.user_id FROM users u JOIN user_activity a ON a.user_id = u.user_id WHERE a.activity_date BETWEEN u.signup_date AND DATE(u.signup_date, '+6 days') GROUP BY u.platform, u.user_id HAVING COUNT(DISTINCT a.activity_date) >= 3) SELECT platform, COUNT(*) AS returning_users FROM qualified GROUP BY platform ORDER BY platform;
Why can’t WHERE COUNT(*) > 100 filter cities directly?|The group total does not exist at the row-filtering stage. Put HAVING COUNT(*) > 100 after GROUP BY city, or filter the aggregated column in an outer query.
#
Which customers disappear after a join?
Agar sabhi registered users ka conversion chahiye, toh unpaid users bhi denominator mein rahenge. Payment filter galat jagah lagaya toh woh gayab ho jaayenge.
Choosing the population|INNER JOIN keeps matching pairs. LEFT JOIN keeps every left record and fills missing right-side values with NULL. RIGHT JOIN preserves the right side. FULL OUTER JOIN preserves unmatched rows from both where supported. CROSS JOIN produces every combination. A self-join uses aliases for two roles of one table.
ON versus WHERE|ON describes eligible matches. WHERE filters the joined rows. After a LEFT JOIN, WHERE s.status = 'Success' rejects a NULL payment. Put that condition inside ON to keep people who did not pay. Use IS NULL to find missing matches. COALESCE can display zero for missing totals.
Conditional aggregation|CASE evaluates a condition for each row. COUNT(DISTINCT CASE WHEN status = 'Success' THEN user_id END) counts successful payers once. With no ELSE, non-matching rows produce NULL and COUNT ignores them. ELSE 0 here could add a fake distinct ID.
Find platform conversion|Use all distinct user IDs as the denominator and matched payment user IDs as the numerator. With no successful payments a platform should still appear with zero payers. Try moving the status filter to WHERE and compare the denominator.
SELECT u.platform, COUNT(DISTINCT u.user_id) AS users, COUNT(DISTINCT s.user_id) AS payers FROM users u LEFT JOIN subscriptions s ON u.user_id=s.user_id AND s.status='Success' GROUP BY u.platform ORDER BY u.platform;
Why is NULL different from zero?|Zero is a known numeric value. NULL indicates missing or unknown information. A profile with zero messages is different from a profile whose event tracking is unavailable. Decide which case applies before filling missing values.
#
How do you avoid updating the same fact twice?
Socho har invoice mein customer ka current phone likha hai. Number badla toh sau jagah update karna padega. Current phone ek jagah rakhne se mismatch kam hoga.
First normal form|Store one value at the chosen level in each field. If you need to query individual interests, a comma-separated list is awkward. A user_interests table with one row per user and interest supports filtering and counting without splitting strings.
Second and third normal forms|In a user_plan table keyed by user and plan, a user name depends on only part of the key. Move it to users for 2NF. If plan_id determines plan_name and subscription_id determines plan_id, storing the plan name in subscriptions creates a transitive dependency. Separate plan details for 3NF.
BCNF and reporting|A determinant is a set of fields that fixes another value. BCNF requires each determinant of a non-trivial functional dependency to be a superkey. It is stronger than 3NF. Analytics teams sometimes copy fields into reporting tables to speed up reads. Define how those fields refresh.
Preserve payment history|Plan P once cost ₹499. It now costs ₹599. Keep the current list price with the plan and the actual paid amount on each payment. Recalculating old payments from today’s list price would change historical revenue.
SELECT plan_type, COUNT(*) AS payments, SUM(amount) AS realized_revenue FROM subscriptions WHERE status='Success' GROUP BY plan_type;
When is repeated data justified?|A historical snapshot such as the city at purchase captures a different fact from the current city. A reporting copy can also be justified if it speeds up frequent reads and has a clear refresh process.
#
How does a database find one row quickly?
Book ke index se topic ka page mil jaata hai. Database index bhi search key se matching rows tak pahunchne mein madad karta hai.
Scan and seek|A scan examines many entries or pages. A selective lookup can use a B-tree index, a sorted structure with branches guiding the lookup toward a small range. A scan can still be efficient for a small table or a query that needs most rows.
Column order|An index on (user_id, activity_date) suits requests for one account over a date range. The leading equality locates a user, then dates narrow the range. A date-only dashboard may benefit from a different leading column. Evaluate the actual workload.
Index trade-offs|Extra indexes consume storage and must be maintained on writes. A clustered structure often stores row data in key order. A secondary index generally stores keys and a way to reach rows. Exact implementations vary. A covering index contains all fields needed by a query.
Inspect two searches|Run this plan for user_id, an integer primary key. Replace the condition with city = 'Delhi'. In this practice schema the ID lookup can use the primary key, while the city filter may scan the table. A scan alone does not prove the query is slow.
EXPLAIN QUERY PLAN SELECT city FROM users WHERE user_id=101;
Would you index every column?|I would start with frequent filters, joins and sort patterns. I’d compare the plan and representative timings, then account for extra storage and slower inserts before keeping an index.
#
What if a payment succeeds halfway?
Paisa record ho gaya lekin premium access nahi mila. Agar dono database updates ek hi transaction mein ho sakte hain, toh ek step fail hone par dono changes undo kar sakte ho.
Atomicity and consistency|Atomicity means all operations in a transaction succeed together or are undone together. Consistency means the transaction preserves defined rules, such as a valid account reference. It depends on the constraints and application logic you actually implement.
Isolation and durability|Isolation governs what concurrent transactions can see. A dirty read sees uncommitted changes. A non-repeatable read sees the same row change. A phantom is a change in the matching set of rows. Durability protects committed results according to the engine’s guarantees.
Commit and rollback|BEGIN starts a transaction. COMMIT finishes it successfully. ROLLBACK discards pending work. A savepoint lets you undo part of an open transaction. Once committed, correcting a mistake usually needs a new compensating operation.
A duplicate payment callback|A gateway may send a success event twice. Store a unique gateway transaction ID so one payment cannot be counted twice. A local rollback cannot reverse an external charge. Reconcile gateway events and retry missing entitlement updates safely.
Gateway reference P42 arrives → record one payment → grant access → commit. If P42 arrives again, recognize the existing payment and avoid a second credit.
Why might a dashboard briefly show fewer payments than the app?|The dashboard could read a delayed replica or an older extract. Compare timestamps, refresh status and source definitions before concluding a payment was lost.
#
How do you break a query into understandable steps?
Excel ki helper sheet jaise CTE ko naam do. Har step ke baad bolo ki ab ek row kya represent karti hai.
CTE and subquery|A subquery is a query inside another statement. A CTE gives a query a name using WITH. Separate multiple CTE definitions with commas. Both can help express stages of a calculation. The database may inline or materialize intermediate results depending on its optimizer.
Views and temporary tables|An ordinary view stores reusable query logic. A materialized view stores results and needs refresh support. A temporary table holds data for a limited lifetime, often a session. Use a CTE for one statement, a view for shared definitions or a temporary table for staged work across queries.
UNION or UNION ALL|UNION stacks compatible result sets and removes duplicate rows. UNION ALL keeps every row. To find unique matched users, combine the two participant columns with UNION. To count how many matches each person has, use UNION ALL so repeated appearances remain.
Find the first match|Stack both participant columns with their dates. Now one row means one person’s appearance in one match. MIN collapses to the earliest date per person. Use ROW_NUMBER when you need the partner from that exact record.
WITH people AS (SELECT user1_id AS user_id, match_date FROM matches UNION ALL SELECT user2_id, match_date FROM matches) SELECT user_id, MIN(match_date) AS first_match FROM people GROUP BY user_id ORDER BY user_id LIMIT 10;
Why might five CTEs be harder to maintain?|Each additional step needs a clear purpose and row definition. Unused stages or repeated reads make validation harder. Keep useful stages and compare execution plans before claiming a speed improvement.
`

+ `#
How do you rank without losing detail?
GROUP BY har group ko ek row bana deta hai. Window function har row ko rakh kar uske saath rank, previous value ya running total dikha sakta hai.
Partition and order|PARTITION BY restarts a calculation for each group. ORDER BY inside OVER determines the sequence within the group. Final ORDER BY controls the displayed rows. For a running total, first sum revenue by day and then sum those daily values in date order.
Ranking ties|For scores 90, 80, 80, 70, ROW_NUMBER assigns 1,2,3,4. RANK gives 1,2,2,4. DENSE_RANK gives 1,2,2,3. Add a unique tie-breaker when selecting exactly three people. Leave user ID out of the ranking order when equal scores must share rank.
Previous and next rows|LAG reads an earlier row and LEAD reads a later row in a defined order. They help compare adjacent activities. To measure time since signup, compare every activity against that user’s fixed signup date. For consecutive calendar days, remove duplicate dates first.
Running revenue|Daily amounts of 100, 40 and 60 give a running total of 100, 140 and 200. The explicit frame starts at the first row and ends at the current row. Try adding PARTITION BY only if the running total should restart by group.
WITH daily AS (SELECT payment_date, SUM(amount) AS revenue FROM subscriptions WHERE status='Success' GROUP BY payment_date) SELECT payment_date, revenue, SUM(revenue) OVER (ORDER BY payment_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM daily ORDER BY payment_date LIMIT 10;
How do you find the top three distinct like counts per city?|Aggregate likes per recipient, apply DENSE_RANK partitioned by city and ordered by likes descending, then filter positions at most three in an outer query. Ties may return more than three people.
#
What makes a query slow?
Agar report mein sirf January aur do columns chahiye, pehle dekho kitna data read ho raha hai. Galat join se lakhon extra rows ban sakti hain.
Read the plan|EXPLAIN describes the engine’s proposed strategy. Look for full scans, index lookups, join order and extra sorting. A plan with actual timing support may run the query, so understand the tool before using it on a large production workload.
Reduce unnecessary work|Select required fields, filter the intended period and check uniqueness of join keys. An explicit date range often allows an index or a partition filter. Applying a function to every date may limit this benefit unless a suitable expression index exists. DISTINCT should express the metric, not hide an accidental multiplication.
Partitioning and scale|Partitioning splits a logical table into sections such as months. Pruning skips irrelevant sections. Sharding distributes data across database nodes. A read replica can serve reports but may lag. Check freshness before comparing results with the primary.
Read one month|For timestamps, an upper bound of Feb 1 exclusive includes late events on Jan 31. Run the example and inspect the plan. A correct range does not magically create an index in the practice schema.
EXPLAIN QUERY PLAN SELECT user_id FROM users WHERE signup_date >= '2026-01-01' AND signup_date < '2026-02-01';
How do you know an optimization worked?|Compare row counts, totals and edge cases before and after. Then compare timings or bytes scanned under similar conditions. A faster wrong answer fails the task.
#
Where should a leadership dashboard read from?
App mein ek payment turant record hota hai. Dashboard ko poore saal ki payments compare karni hain. Dono ka workload alag hai.
OLTP and OLAP|Online transaction processing supports small frequent writes and lookups. Online analytical processing supports large scans and aggregations. Row-oriented storage keeps fields of a record together. Column-oriented storage groups values of a field, useful when only a few columns are read across many records.
Facts and dimensions|A fact table captures a measurable event at a defined grain, such as a payment. Dimensions describe the context, such as user, city, plan or calendar. A star schema joins dimensions directly to the fact. A snowflake breaks some dimensions into related tables.
History and reporting|A warehouse holds prepared data for analysis. A lake can retain raw files and varied formats. A data mart serves one business area. A Type 1 dimension update overwrites the previous value. Type 2 keeps dated versions so historical reports can use the appropriate version.
Revenue attribution|A person paid in Delhi and later moved to Pune. Joining to today’s city attributes their old payment to Pune. If the business asks for city at purchase, store the historical city or join a dated dimension. This example reports by current city.
SELECT u.city, SUM(s.amount) AS revenue FROM subscriptions s JOIN users u ON u.user_id=s.user_id WHERE s.status='Success' GROUP BY u.city ORDER BY revenue DESC;
Why should heavy dashboards avoid the live app database?|Large scans compete with customer transactions for resources. A warehouse, replica or scheduled summary can reduce that impact, with an explicit freshness trade-off.
#
How does a dashboard get fresh data?
Jaise tum daily Excel files combine karke report banate ho, pipeline wahi kaam automatically karti hai. Har run mein duplicate aur missing records check karne padte hain.
Sources and APIs|An API provides an agreed way to request or exchange data. An endpoint may return paginated JSON records. A batch job collects updates on a schedule. A stream processes events as they arrive. Record the event time separately from arrival time.
ETL and ELT|Extract, transform, load cleans data before loading the destination. Extract, load, transform stages raw data first and uses destination compute to clean it. Incremental loads fetch changes since a checkpoint. Allow for late records using a lookback period or change tracking.
Trust the numbers|Validate key uniqueness, required fields, volume, freshness and source totals. An idempotent load produces the same intended state when retried. Use stable event IDs. Two genuine payments of ₹499 must both count, while two deliveries of the same payment should count once.
Apply this to bounced emails|Preserve every raw attachment even when filenames repeat. Track source file and message identifiers. In the reporting layer, decide whether the business wants all bounce events or unique affected addresses. Those counts answer different questions.
Raw files → retain every original → parse email and reason → flag suspected retries → publish event count and distinct address count.
A dashboard is 30% below yesterday. What should you verify before interpreting it?|Check the load completion time, time zone, source counts and failed batches. Reconcile by hour before comparing product behavior.
#
What makes a product metric trustworthy?
Metric bolne se pehle poochho kaun count hoga, kya action chahiye aur kitne din ka window hai. Denominator badla toh business meaning badal jaata hai.
Engagement|DAU counts unique active users in a day. WAU and MAU use defined weekly and monthly windows. Decide whether an app open qualifies or a meaningful event is required. DAU divided by MAU describes daily reach within the monthly active population. State whether DAU is one day or an average.
Funnels and retention|For a signup → like → match funnel, require the same person at every relevant stage and define whether event order matters. A cohort shares a starting period. Exact Day 7 means signup date plus seven calendar days. First seven days means days 0–6. Only compare cohorts with enough observation time.
Revenue and churn|ARPU uses all registered users for this exercise. ARPPU uses payers. CAC is acquisition spend divided by new customers acquired under the chosen definition. LTV estimates lifetime customer value under explicit revenue or margin assumptions. Churn needs an at-risk population and a defined loss event. A dating-app exit can have several causes.
Compute 14-day ARPU|600 registered users, 60 payers and ₹30,000 revenue imply ARPU ₹50 and ARPPU ₹500. Filter successful payments in the join to preserve every user. Multiply by 1.0 before division in SQLite.
SELECT u.city, COUNT(DISTINCT u.user_id) AS users, COALESCE(SUM(s.amount),0) AS revenue, ROUND(1.0*COALESCE(SUM(s.amount),0)/COUNT(DISTINCT u.user_id),2) AS arpu FROM users u LEFT JOIN subscriptions s ON s.user_id=u.user_id AND s.status='Success' AND s.payment_date BETWEEN u.signup_date AND DATE(u.signup_date,'+13 days') GROUP BY u.city ORDER BY arpu DESC, u.city;
Why should a zero-retention cohort appear?|A complete cohort with zero returns indicates a real outcome. Preserve the signup population. An immature cohort with no chance to reach Day 7 should be marked pending or excluded from mature-cohort comparisons.
#
Did the experiment actually work?
Do versions ke percentages alag dikh sakte hain sirf chance se bhi. Pehle decide karo kya improve karna hai, phir sample aur uncertainty dekho.
Design before launch|Define a hypothesis, eligible population, randomization unit, primary metric and guardrails. Assign consistently and avoid exposing a user to both experiences. Estimate sample size based on baseline rate, minimum meaningful effect, significance level and desired power. Check the observed allocation against the plan.
Read the difference|A conversion rate moving from 10% to 12% gains 2 percentage points. Relative lift is 2 divided by 10, or 20%. A confidence interval describes uncertainty in the estimated effect. For a two-sided test, an appropriate 95% interval spanning zero does not establish a difference at the 5% level.
Interpret the evidence|The null hypothesis often assumes no effect. A p-value is the probability, under the null model, of results at least as extreme as those observed. It is not the probability the null is true. Avoid repeatedly checking a fixed-horizon test and stopping on the first favorable result.
Compare your two variants|A had 65 payers out of 600, B had 61 out of 600. The difference is about 0.67 percentage points. A rough 95% interval for A minus B is about −2.8 to +4.1 points under independent sampling. User ID parity here is a simulation. Real allocation needs validation.
SELECT CASE WHEN u.user_id%2=0 THEN 'A' ELSE 'B' END AS variant, COUNT(DISTINCT u.user_id) AS users, COUNT(DISTINCT s.user_id) AS payers FROM users u LEFT JOIN subscriptions s ON u.user_id=s.user_id AND s.status='Success' AND s.payment_date BETWEEN u.signup_date AND DATE(u.signup_date,'+6 days') GROUP BY variant;
Would you launch A immediately?|I would report the observed lead and uncertainty, check sample allocation and guardrails, then follow the pre-agreed decision rule. A small observed lead alone is weak evidence.
#
How do you investigate a drop in conversations?
Pehle confirm karo ki data sahi aa raha hai. Phir dekho kaunsa step, kaunsa platform aur kis date se drop hua. Uske baad solution propose karo.
Define the problem|Clarify whether conversations means any message, first message to a match or a two-way exchange. Establish the period, comparison baseline and denominator. Compare like weekdays and check for partial-day reporting, time zone changes and broken instrumentation.
Locate the affected step|Break down active users, likes per active user, match rate and first-message rate. Segment by app version, platform, city, tenure and acquisition channel. Compare each segment’s volume and rate. A shift toward a lower-converting segment can change the overall rate without a within-segment decline.
Test a hypothesis|If the drop begins after an Android release, compare chat screen opens, send attempts and delivery events against earlier versions. Verify errors with engineering. For an optional conversation prompt, measure two-way conversations and watch reports, blocks and opt-outs.
Question the metric|146 of 1,016 matched users sent a message on their first match date, about 14.37%. Date-only records cannot prove that the message followed that match or went to that partner. A match at 11:58 pm gets only two minutes before midnight.
Better measurement → capture match_id, sender_id and timestamps → count first messages in the next 24 hours → measure replies and safety outcomes.
How would you present the finding to leadership?|State what changed and where, identify evidence and uncertainty, propose a next action with an owner, and name a success metric and a guardrail. Keep proposed causes separate from confirmed findings.
#
How do you explain an internal move?
Designation same ho sakta hai, lekin kaam ka focus badal sakta hai. Apne actual project se dikhao ki tum analysis ko decision tak kaise le gaye.
Build a credible introduction|Start with your current role, the decisions you support and one concrete example. Explain the part you owned. Connect the next role to a skill you want to deepen, such as measuring engagement and testing product changes. Stick to outcomes you can verify.
Tell a project story|Use situation, task, action and result. For the GCC lead tracker, describe the risk of routing existing accounts as prospects, how you checked two datasets, how branch feedback worked, and how you verified the final list. If you did not measure revenue impact, say what you observed instead.
Handle the SQL gap|Explain that Excel has been your main recent tool and describe what you have practised in SQL. Be ready to demonstrate a join, a cohort and a window calculation. If you get stuck, explain your base population, the grain of each table and your validation plan.
A 60-second answer|Adapt the wording to your actual work. Avoid claiming product launches you did not own. Tie one transferable skill to one new challenge.
At Naukri I work with sales and operations data. In the GCC lead process I checked prospective accounts against existing customer records before routing them. That taught me to define eligibility and validate counts. At Aisle I want to apply that discipline to signup, engagement and retention, and learn how the product team evaluates experiments.
What would you do in your first month?|Meet the product and data teams, map the user journey, review event definitions, reproduce one dashboard independently and investigate one agreed question. Explain how you would communicate gaps before proposing a change.`
const units=lessons.trim().split(/\n#\n/).map(s=>s.split('\n'))
