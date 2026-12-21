-- Declared inputs and outputs, for calling a workflow from another one or from the API.
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS inputs jsonb NOT NULL DEFAULT '[]';
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS outputs jsonb NOT NULL DEFAULT '[]'
