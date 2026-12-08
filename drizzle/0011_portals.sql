CREATE TABLE IF NOT EXISTS portals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  intro text NOT NULL DEFAULT '',
  token text NOT NULL UNIQUE,
  access text NOT NULL DEFAULT 'public',
  tenant_id uuid REFERENCES tenants (id) ON DELETE SET NULL,
  accent text NOT NULL DEFAULT '',
  form_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
