-- Adds a type to lead photos: design (finalised design), fabric (finalised fabric) or reference.
-- Safe to run more than once on an existing PostgreSQL / Supabase database; existing photos become "reference".
ALTER TABLE lead_attachments ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'reference';
DO $$ BEGIN
  ALTER TABLE lead_attachments ADD CONSTRAINT lead_attachments_kind_chk CHECK (kind IN ('design','fabric','reference'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
