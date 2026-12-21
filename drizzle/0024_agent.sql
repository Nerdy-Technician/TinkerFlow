-- What an agent step proposed, kept on its approval so exactly those calls run once approved.
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS payload jsonb
