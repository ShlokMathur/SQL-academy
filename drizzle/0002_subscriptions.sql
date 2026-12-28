CREATE TABLE IF NOT EXISTS academy_subscriptions (
 user_id TEXT NOT NULL REFERENCES academy_accounts(user_id) ON DELETE RESTRICT,
 mode TEXT NOT NULL CHECK(mode IN ('test','live')),
 tier TEXT NOT NULL CHECK(tier IN ('basic','pro')),
 plan_id TEXT NOT NULL,
 provider_id TEXT UNIQUE,
 status TEXT NOT NULL DEFAULT 'creating',
 payment_id TEXT UNIQUE,
 paid_until INTEGER NOT NULL DEFAULT 0,
 cancel_scheduled INTEGER NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,mode)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_subscription_events (
 event_id TEXT PRIMARY KEY,
 received_at INTEGER NOT NULL
);
