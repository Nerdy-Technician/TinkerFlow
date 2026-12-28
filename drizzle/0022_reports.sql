-- Scheduled reports per tenant, emailed by the worker.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS report_schedule text NOT NULL DEFAULT 'off';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS report_recipients text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS report_last_sent_at timestamptz
