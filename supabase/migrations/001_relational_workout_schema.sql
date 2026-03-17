-- =============================================================================
-- Atlas Relational Workout Schema
-- =============================================================================
-- Migrates from single JSON-blob-per-user tables to proper relational tables.
-- Run this AFTER the app is deployed with workoutId support.
--
-- Current tables (JSON blobs, kept for backward compat during migration):
--   plans, workout_logs, session_meta, dismissed_shifts, workout_history
--
-- New tables (relational, production-ready):
--   scheduled_workouts, workout_sessions, logged_sets
-- =============================================================================

-- ── month_data (persisted schedule with workoutIds) ─────────────────────────
-- Stores the full monthData array (with shifts applied and stable workoutIds).
-- This is the bridge table: same JSON-blob pattern as existing tables,
-- but enables workoutId-based logging immediately.
CREATE TABLE IF NOT EXISTS month_data (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE month_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own month_data"
  ON month_data FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── Phase 2: Relational tables (for future migration) ──────────────────────
-- These tables are created now so the schema is ready. The app will migrate
-- to writing here once the JSON-blob sync is stable with workoutIds.

-- Scheduled workouts: each training day in a plan
CREATE TABLE IF NOT EXISTS scheduled_workouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  workout_id TEXT NOT NULL,           -- matches day.workoutId in monthData
  week_num INT NOT NULL,
  day_num INT NOT NULL,
  scheduled_date DATE,
  label TEXT NOT NULL,                -- "PUSH A", "PULL B", etc.
  is_rest BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, completed, skipped, shifted
  exercises JSONB NOT NULL DEFAULT '[]',   -- prescribed exercises with targets
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, workout_id)
);

ALTER TABLE scheduled_workouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own scheduled_workouts"
  ON scheduled_workouts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workout sessions: actual gym visits
CREATE TABLE IF NOT EXISTS workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scheduled_workout_id UUID REFERENCES scheduled_workouts(id) ON DELETE SET NULL,
  workout_id TEXT,                    -- denormalized for fast lookups
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  duration_seconds INT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE workout_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own workout_sessions"
  ON workout_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Logged sets: individual sets performed
CREATE TABLE IF NOT EXISTS logged_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL,           -- stable exercise identifier from exercise-data.js
  set_number INT NOT NULL,             -- 0-indexed within exercise
  weight NUMERIC NOT NULL DEFAULT 0,
  reps INT NOT NULL DEFAULT 0,
  rpe NUMERIC,                         -- 6-10, nullable
  target_weight NUMERIC,
  target_reps INT,
  completed BOOLEAN NOT NULL DEFAULT false,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE logged_sets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own logged_sets"
  ON logged_sets FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── Indexes for common query patterns ───────────────────────────────────────

-- "Show my workout history" (ordered by date)
CREATE INDEX IF NOT EXISTS idx_sessions_user_date
  ON workout_sessions(user_id, started_at DESC);

-- "Show all sets for a session"
CREATE INDEX IF NOT EXISTS idx_sets_session
  ON logged_sets(session_id);

-- "Show my history for bench press" (exercise-level queries)
CREATE INDEX IF NOT EXISTS idx_sets_user_exercise
  ON logged_sets(user_id, exercise_id, logged_at DESC);

-- "Find the scheduled workout by workoutId" (log key lookups)
CREATE INDEX IF NOT EXISTS idx_scheduled_workout_id
  ON scheduled_workouts(user_id, workout_id);

-- "All scheduled workouts for a plan"
CREATE INDEX IF NOT EXISTS idx_scheduled_plan
  ON scheduled_workouts(user_id, plan_id);

-- ── Helpful views ───────────────────────────────────────────────────────────

-- Personal records per exercise (weight, estimated 1RM, volume)
CREATE OR REPLACE VIEW exercise_prs AS
SELECT DISTINCT ON (user_id, exercise_id)
  user_id,
  exercise_id,
  weight AS pr_weight,
  reps AS pr_reps,
  ROUND(weight * (1 + reps::numeric / 30)) AS est_1rm,
  weight * reps AS set_volume,
  logged_at
FROM logged_sets
WHERE weight > 0 AND reps > 0
ORDER BY user_id, exercise_id, weight DESC, logged_at DESC;

-- Weekly volume summary
CREATE OR REPLACE VIEW weekly_volume AS
SELECT
  ls.user_id,
  date_trunc('week', ws.started_at) AS week_start,
  COUNT(DISTINCT ws.id) AS sessions,
  COUNT(ls.id) AS total_sets,
  SUM(ls.weight * ls.reps) AS total_volume,
  COUNT(DISTINCT ls.exercise_id) AS unique_exercises
FROM logged_sets ls
JOIN workout_sessions ws ON ws.id = ls.session_id
GROUP BY ls.user_id, date_trunc('week', ws.started_at);
