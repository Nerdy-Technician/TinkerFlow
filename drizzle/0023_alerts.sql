-- Shared alert inbox: ordered routes from one endpoint to workflows, and a log of what arrived.
CREATE TABLE IF NOT EXISTS alert_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position integer NOT NULL DEFAULT 0,
  name text NOT NULL,
  field text NOT NULL DEFAULT '',
  op text NOT NULL DEFAULT 'equals',
  value text NOT NULL DEFAULT '',
  workflow_id uuid NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  tenant_field text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS alert_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  received_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}',
  route_id uuid,
  route_name text NOT NULL DEFAULT '',
  tenant_id uuid,
  run_ids jsonb NOT NULL DEFAULT '[]',
  note text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS alert_events_received_idx ON alert_events (received_at DESC)
