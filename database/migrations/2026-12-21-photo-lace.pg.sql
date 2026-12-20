-- Adds "lace" (finalised lace / border photos) to the photo types. Run after 2026-12-20-photo-type.pg.sql.
-- Safe to run more than once.
ALTER TABLE lead_attachments ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'reference';
ALTER TABLE lead_attachments DROP CONSTRAINT IF EXISTS lead_attachments_kind_chk;
ALTER TABLE lead_attachments ADD CONSTRAINT lead_attachments_kind_chk CHECK (kind IN ('design','fabric','lace','reference'));
