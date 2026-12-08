ALTER TABLE api_tokens ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'admin';
ALTER TABLE api_tokens ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants (id) ON DELETE CASCADE;
ALTER TABLE api_tokens ADD COLUMN IF NOT EXISTS expires_at timestamptz;
