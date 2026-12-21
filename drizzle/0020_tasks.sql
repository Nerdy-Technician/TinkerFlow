-- Who decided an approval, for the tasks inbox and the audit trail.
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS decided_by text NOT NULL DEFAULT ''
