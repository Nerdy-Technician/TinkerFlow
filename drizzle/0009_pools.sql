ALTER TABLE workflows ADD COLUMN IF NOT EXISTS worker_label text NOT NULL DEFAULT '';
ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS worker_label text NOT NULL DEFAULT '';
ALTER TABLE worker_heartbeats ADD COLUMN IF NOT EXISTS labels text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES tenants (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS data_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants (id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT 'null'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS data_records_global_key ON data_records (key) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS data_records_tenant_key ON data_records (tenant_id, key) WHERE tenant_id IS NOT NULL;
