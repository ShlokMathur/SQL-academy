CREATE TABLE IF NOT EXISTS academy_accounts (
  user_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  state_json TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK(is_test IN (0,1)),
  source TEXT NOT NULL DEFAULT 'direct',
  first_query_at TEXT,
  activated_at TEXT,
  practice_passes INTEGER NOT NULL DEFAULT 0,
  units_passed INTEGER NOT NULL DEFAULT 0,
  lessons_studied INTEGER NOT NULL DEFAULT 0,
  trial_preview INTEGER NOT NULL DEFAULT 0 CHECK(trial_preview IN (0,1)),
  price_interest TEXT CHECK(price_interest IN ('free','monthly','one-time','basic','pro')),
  price_interest_at TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_days (
  user_id TEXT NOT NULL REFERENCES academy_accounts(user_id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY(user_id,day)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS academy_days_date ON academy_days(day);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES academy_accounts(user_id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK(category IN ('bug','lesson','grading','video','idea','other')),
  lesson_id TEXT,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS academy_feedback_category ON academy_feedback(category,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_rate_limits (
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  requests INTEGER NOT NULL,
  PRIMARY KEY(user_id,action)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS academy_test_checkout (
  user_id TEXT PRIMARY KEY REFERENCES academy_accounts(user_id) ON DELETE CASCADE,
  quote_id TEXT NOT NULL UNIQUE,
  choice TEXT NOT NULL CHECK(choice IN ('monthly','one-time')),
  amount_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
