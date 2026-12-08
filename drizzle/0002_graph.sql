ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS pos_x real;
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS pos_y real;
CREATE TABLE IF NOT EXISTS workflow_edges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  from_key text NOT NULL,
  to_key text NOT NULL,
  on_status text NOT NULL DEFAULT 'success',
  condition jsonb
);
CREATE INDEX IF NOT EXISTS workflow_edges_workflow_idx ON workflow_edges (workflow_id);
ALTER TABLE run_steps ADD COLUMN IF NOT EXISTS duration_ms integer;
