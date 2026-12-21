-- Workflow tests: a saved run's trigger input and step outputs, replayed against the draft.
CREATE TABLE IF NOT EXISTS workflow_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  name text NOT NULL,
  trigger_payload jsonb NOT NULL DEFAULT '{}',
  recorded jsonb NOT NULL DEFAULT '{}',
  expected_status text NOT NULL DEFAULT 'succeeded',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_run_at timestamptz,
  last_passed boolean,
  last_result jsonb
);
CREATE INDEX IF NOT EXISTS workflow_tests_workflow_idx ON workflow_tests (workflow_id)
;
-- The tenant whose run a test was saved from, so tenant-limited staff only see their own.
ALTER TABLE workflow_tests ADD COLUMN IF NOT EXISTS tenant_id uuid
