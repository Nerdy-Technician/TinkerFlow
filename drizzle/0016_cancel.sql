-- Asking a running run to stop. The worker checks this before each step.
ALTER TABLE runs ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS cancelled_by text NOT NULL DEFAULT '';
