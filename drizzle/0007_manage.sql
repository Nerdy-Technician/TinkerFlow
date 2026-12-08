ALTER TABLE workflows ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT '';
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS tags jsonb NOT NULL DEFAULT '[]';
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS max_concurrent integer NOT NULL DEFAULT 0;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS webhook_response text NOT NULL DEFAULT 'immediate';
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS poll_interval_seconds integer NOT NULL DEFAULT 300;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS poll_operation_id uuid;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS poll_cursor text;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS imap_credential_id uuid;

ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS retries integer NOT NULL DEFAULT 0;
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS timeout_ms integer NOT NULL DEFAULT 30000;
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS continue_on_error boolean NOT NULL DEFAULT false;
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS paginate boolean NOT NULL DEFAULT false;
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS pinned jsonb;

ALTER TABLE runs ADD COLUMN IF NOT EXISTS response_status integer;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS response_body text;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS workflow_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES workflows (id) ON DELETE CASCADE,
  name text NOT NULL,
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_versions_workflow_idx ON workflow_versions (workflow_id, created_at DESC);
