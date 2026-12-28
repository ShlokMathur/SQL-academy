const checks=`Which tool actually manages tables and concurrent updates?|PostgreSQL|SQL syntax|The query editor|PostgreSQL is a database management system. SQL expresses requests and the editor lets you write them.
What describes the columns, types and rules of a table?|Schema|Instance|Record|A schema defines the structure. The current rows form an instance.
Which component holds recently used pages for fast access?|Buffer cache in memory|Nightly backup|Foreign key|The buffer cache reduces repeated storage reads.
A table has 5 columns and 800 rows. What is its degree?|5|800|4,000|Degree counts attributes. Here the row count is 800.
Which step should retrieve profile fields for an authenticated mobile user?|An authorized backend request|Downloading the entire users table|A public workbook link|The backend checks access and returns only fields the app should receive.
Can one account have two payments with different subscription IDs?|Yes, the user ID can repeat|No, foreign keys are always unique|Only when the first payment is deleted|A foreign key can appear in many related records.
What does a candidate key need to be?|Minimal and unique|Numeric and sorted|A field that sometimes repeats|Dropping any part of a candidate key must remove its uniqueness guarantee.
A field must always have a value. Which constraint enforces this?|NOT NULL|DEFAULT alone|UNIQUE alone|A supplied NULL can bypass a default. NOT NULL disallows it.
Which key fits a raw event table with many actions per person each day?|A unique event ID|The date alone|User ID and date only|Two events can share the same user and date.
A database rejects a payment for a nonexistent user under an enforced reference. What protected the data?|Foreign key|Column alias|Composite index alone|The foreign key enforces the relationship to the referenced user.
How many joined rows can two payments and five events produce for the same user?|10|7|5|Each payment pairs with all five events.
Which relationship fits users with many interests and interests shared by many users?|Many-to-many|One-to-one|Many-to-one only|A linking table records user and interest pairs.
What is the grain of a daily platform summary?|One row per date and platform|One row per user|One row per event|Both dimensions are needed to identify the summary row.
Two separate purchases are both ₹499. What does SUM(DISTINCT amount) return for them?|₹499|₹998|₹0|It collapses equal amounts, even if the payment IDs differ.
A customer summary has one row per city and a revenue summary has one row per city. Which join is appropriate for city reporting?|Join on city|Cross join|Join on matching totals|Unique city keys line up the summaries without multiplying rows.
Which command changes an existing city value?|UPDATE|ALTER TABLE|INSERT|UPDATE edits data already in a row.
Which statement removes a table definition?|DROP TABLE|DELETE FROM|TRUNCATE TABLE|DELETE and TRUNCATE keep the table definition.
Which command gives read privileges in a system supporting SQL permissions?|GRANT|COMMIT|ROLLBACK|GRANT manages permissions.
A job inserted a new batch. Which action makes the transaction permanent?|COMMIT|SELECT|REVOKE|Commit completes the transaction successfully.
Which operation can target just failed payments using WHERE?|DELETE|TRUNCATE|DROP|DELETE can filter rows. Preview the condition before making changes.
What does COUNT(email) skip?|NULL emails|Repeated valid addresses|Empty text strings|COUNT of a column counts non-NULL values including repeats.
Which clause guarantees the final presentation order?|ORDER BY|GROUP BY|DISTINCT|Neither grouping nor duplicate removal guarantees display order.
When should a signup date range normally be applied?|WHERE before grouping|After LIMIT|Inside the column alias|Filter eligible rows before building groups.
A user has five events across two days. What does COUNT(DISTINCT activity_date) yield for date-only values?|2|5|1|Each unique date contributes once.
A user signed up Jan 2 and was active Jan 2, 6 and 9. How many days count in days 0–6?|2|3|1|The window ends Jan 8 inclusive. Jan 9 is Day 7.
Which join keeps all registered users when some never paid?|Users LEFT JOIN payments|Users INNER JOIN payments|Users CROSS JOIN payments|The left input defines the population to preserve.
How do you find users with no matching payment after a left join?|WHERE s.payment_id IS NULL|WHERE s.payment_id = NULL|WHERE s.amount = 0|A missing right record gives NULL. Equality to NULL does not evaluate true.
What does COALESCE(NULL,0) return?|0|NULL|An error|COALESCE returns the first non-NULL expression.
Which counts unique successful payers when the input includes failed payments?|COUNT(DISTINCT CASE WHEN status='Success' THEN user_id END)|COUNT(status)|SUM(DISTINCT amount)|The CASE returns a user ID for success and NULL otherwise.
What does a cross join of three cities and four plans produce?|12 combinations|7 combinations|3 combinations|A cross join pairs every city with every plan.
Which design helps analyze individual interests?|One user-interest pair per row|All interests in a comma-separated cell|Columns named interest1 through interest50|Pairs can be filtered, counted and constrained independently.
A user name depends on only the user half of a composite key. What is this?|Partial dependency|A phantom read|A window partition|This is the dependency addressed by second normal form.
What should preserve the actual transaction value after a plan price changes?|Amount on the payment record|Today’s plan price|Average historical price|The agreed amount at purchase is a historical fact.
A plan name depends on plan_id which depends on payment_id. What helps remove the transitive dependency?|Keep plan details in a plans table|Repeat the plan name on every payment|Add another index only|Separating the plan attribute removes redundant copies from payments.
Which condition describes BCNF?|Every non-trivial determinant is a superkey|Every column is unique|Every table has a single numeric key|BCNF checks functional dependencies, including those involving alternate keys.
What is a selective lookup?|A search that returns a small share of rows|A search that always needs every row|Any SELECT statement|A selective lookup often benefits from an index.
Which index naturally serves one city followed by a signup date range?|city, signup_date|gender, platform|signup_date alone in all cases|Leading equality on city allows a narrower date scan within that city.
What is a covering index for a given query?|It contains all columns the query needs|It is always the primary key|It stores a full backup|Coverage depends on the requested fields.
A report reads almost every row in a tiny table. Why might a scan be sensible?|An index may add more work than a simple scan|The optimizer cannot read indexes|A scan always uses less memory|The engine compares costs. A scan can be cheap for a tiny table.
You add a new index to a busy payment table. What should be measured besides read speed?|Write latency and storage|Only column names|Only the number of tables|Index maintenance consumes resources when data changes.
Which ACID property concerns committed records after a restart?|Durability|Isolation|Atomicity|Durability concerns survival of committed work.
What is a dirty read?|Reading another transaction’s uncommitted update|Reading the same row twice|Reading an index|An uncommitted value might later disappear on rollback.
What lets you roll back part of an open transaction?|SAVEPOINT|DROP|A read replica|A savepoint identifies a point inside the current transaction.
A committed charge is wrong. Can a normal ROLLBACK undo the finished transaction?|No, use a corrective operation|Yes, without limits|Yes, after restarting|A completed transaction needs a separate correction under the relevant business process.
Two callbacks have the same gateway reference. What prevents giving access twice?|A unique transaction reference with idempotent handling|A higher price|Sorting by callback time|Retries should have the same intended effect as processing the event once.
Which operation retains every matching appearance in a participant list?|UNION ALL|UNION|SELECT DISTINCT|UNION ALL stacks rows including duplicates.
How do you separate two named CTEs in one WITH clause?|A comma|A statement terminator|A second SELECT without a separator|Both named queries belong to one statement.
What requires a refresh strategy because it stores a query result?|Materialized view|Column alias|Ordinary CTE|Stored results can become stale as source data changes.
What is the simplest way to get only the earliest match date per user after stacking participant IDs?|MIN(match_date) grouped by user|MAX(match_date)|COUNT(match_date)|MIN returns the earliest date in each group.
A large intermediate dataset is reused across several statements in one session. What can hold it?|Temporary table|A single CTE name across all statements|A SELECT alias|Temporary tables can persist for a session, while a CTE is scoped to one statement.
For scores 9, 8, 8, 7 what is the last RANK in descending order?|4|3|2|Two rows occupy rank 2, so rank 3 is skipped.
Which function reads the previous ordered row?|LAG|LEAD|MIN in every situation|LAG looks backward within the window order.
How do you restart cumulative revenue for each plan?|PARTITION BY plan_type|ORDER BY plan_type alone|GROUP BY payment_date alone|A partition independently restarts the calculation.
A tie should share rank. Which window order allows that?|ORDER BY likes DESC|ORDER BY likes DESC, unique_user_id|ORDER BY unique_user_id|All window ordering fields must tie for a shared rank.
Which frame describes a cumulative sum through the current row?|ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW|ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING|ROWS BETWEEN 1 PRECEDING AND CURRENT ROW|The frame begins with the first row and expands through each current row.
What can EXPLAIN help you inspect?|The planned access path|Only the final row count|The dashboard color theme|It describes planned operations such as scans and lookups.
Which filter includes every timestamp on Jan 31 while excluding February?|Less than Feb 1 and at least Jan 1|Less than Jan 31|At most Jan 31 at midnight|The half-open date interval includes all times through the last day.
How does partition pruning save work?|It skips irrelevant data partitions|It creates a fresh backup|It merges all indexes|Eligible partitions can be identified from suitable conditions.
What is the first check after speeding up a revenue query?|Compare results and totals with a trusted baseline|Remove all WHERE filters|Check formatting alone|Performance improvements must preserve business meaning.
A read replica reports fewer signups for the last minute. What should you check?|Replication lag|Only the column count|The spelling of the dashboard title|Updates can reach a replica after they reach the primary.
Which is a typical OLTP operation?|Recording a single purchase|Summarizing five years of revenue|Building an annual cohort report|OLTP handles frequent individual application transactions.
Which field is a measure in a payment fact table?|Payment amount|City name|Plan description|Payment amount can be aggregated at the transaction grain.
Which dimension strategy preserves earlier versions with dates?|Type 2|Type 1 overwrite|Always use the latest row|Effective dates let you reconstruct attributes at a point in time.
Which structure places dimensions around a central fact table?|Star schema|Single JSON document|Transaction log|The fact joins directly to descriptive dimensions.
What is a data mart typically built for?|A focused business domain|Storing only application passwords|Replacing all transaction systems|A mart focuses on needs such as marketing or sales analysis.
A record arrived today but was created last week. Which field measures when the business action occurred?|Event time|Ingestion time|Job completion time|Late data can arrive long after the underlying action.
Which pipeline transforms before loading?|ETL|ELT|OLAP|ETL means extract, transform, load.
What does an incremental load normally fetch?|Changes since a checkpoint|Every source record by definition|Only rows with NULL keys|A checkpoint helps avoid repeatedly loading unchanged data.
A paginated API returned 100 records but advertises 420. What should the job do?|Follow the next-page cursor until complete|Assume the first 100 are everything|Duplicate the first page four times|Pagination divides one logical result into smaller responses.
A report includes two legitimate purchases of ₹499. Which identifier should distinguish them?|Transaction ID|Amount alone|City name|Matching prices are common and do not identify a specific event.
₹12,000 revenue, 300 registered users and 30 payers. What is ARPPU?|₹400|₹40|₹4,000|Divide revenue by the 30 paying users.
A Jan 28 signup reaches exact Day 7 on which date?|Feb 4|Feb 3|Feb 5|Jan 28 is Day 0. Add seven calendar days.
One user opens an app ten times today. How much do they contribute to DAU?|1|10|0.1|Daily active users count people once per day.
₹90,000 in acquisition costs generated 300 new customers. What is CAC?|₹300|₹3,000|₹30|Divide the attributable cost by the newly acquired customers.
A cohort signed up yesterday. How should you present exact Day 7 retention today?|Pending observation|0% retained|100% retained|They have not yet reached Day 7.
Conversion increased from 8% to 10%. What is the relative lift?|25%|2%|20%|The increase is 2 percentage points divided by the 8% baseline.
Which is a guardrail for a test aimed at more conversations?|Report or block rate|The font used for the report|Total number of SQL tables|A guardrail checks for a harmful side effect.
What does a p-value of 0.03 mean under the specified null model?|Results at least as extreme occur with probability 3%|The null has a 3% probability of being true|The feature increases conversion by 3%|The probability is conditional on the null model and assumptions.
A 95% interval for the rate difference runs from −1 to +3 percentage points. What does it include?|Both possible harm and benefit|Only a positive lift|Only a negative lift|The interval spans zero and effects in both directions.
Why choose the minimum meaningful effect before a test?|To plan sample size around a useful improvement|To guarantee a winning variant|To remove all sampling variation|A smaller target effect generally requires more observations at fixed power.
DAU drops at midnight on a new release. What should you check early?|Instrumentation and comparable reporting windows|Only new pricing|Only annual revenue|An apparent change can result from data loss or shifted boundaries.
Which data confirms that a message was sent to the first match after matching?|Match or conversation ID and timestamps|Date and sender alone|User city alone|Same-day events alone cannot establish the recipient or the order.
Why might a same-day conversion metric disadvantage late-night matches?|Less time before the calendar day ends|Late-night matches are excluded by SQL|It guarantees fewer users sign up|A rolling 24-hour window gives equal follow-up time.
Metrics fell only on a new Android version. What is a useful next check?|Compare send attempts, errors and delivery by version|Immediately replace pricing on both platforms|Increase all marketing budgets|Version-specific evidence can isolate the step that failed.
What makes a proposed icebreaker experiment more informative?|Measure replies as well as messages and reports|Only count prompt impressions|Only count installations|A reply measures interaction quality and reports reveal possible downside.
How should you address a year away from daily SQL work?|Describe your recent tools and demonstrate current SQL skills|Claim daily production SQL work|Avoid every technical example|A transparent explanation plus a live example shows current ability.
Which part of a project story shows individual ownership?|What you personally checked or changed|Only the total team size|Only the project title|Explain your action and how you verified its result.
What is a credible first-month goal in a new business unit?|Reproduce a core metric and validate its definition|Promise a revenue increase before seeing data|Replace every existing report|An independently verified baseline helps build trust.
How should you describe an unmeasured project benefit?|Explain observed outcomes and what remains unmeasured|Invent an exact percentage|Present team revenue as your individual contribution|Specific evidence supports a credible interview answer.
How can you connect lead validation to a signup funnel?|Explain eligibility, duplicates and the base population|Assume recruiters and daters behave identically|Discuss workbook colors only|Both require a defensible definition of who enters each stage.`.split('\n').map((row,i)=>{let [q,...a]=row.split('|'),why=a.pop();return {q,a,why,m:Math.floor(i/5)}})
