-- Adds a type to lead photos: design (finalised design), fabric (finalised fabric) or reference.
-- Safe to run once on an existing MySQL database; existing photos become "reference".
ALTER TABLE lead_attachments ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'reference' AFTER caption;
