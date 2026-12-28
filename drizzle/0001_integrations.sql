-- V7 strictly test-only commerce, opt-in AI usage limits. No provider credentials stored.
CREATE TABLE IF NOT EXISTS academy_tutor_usage (
  scope TEXT NOT NULL,
  bucket TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(scope,bucket)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_provider_checkouts (
  local_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES academy_accounts(user_id) ON DELETE CASCADE,
  request_key TEXT NOT NULL,
  choice TEXT NOT NULL CHECK(choice IN ('monthly','one-time')),
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  provider_id TEXT UNIQUE,
  payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'creating',
  valid_until INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id,request_key)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS academy_provider_user ON academy_provider_checkouts(user_id,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_provider_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  local_id TEXT NOT NULL REFERENCES academy_provider_checkouts(local_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS academy_provider_events_local ON academy_provider_events(local_id);
