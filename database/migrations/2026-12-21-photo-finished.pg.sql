-- 1) Adds "finished" (photo of the completed, stitched outfit) to the order photo types.
-- 2) Adds an optional photo to each fabric / lace stock item.
-- Includes everything from the two earlier photo migrations, so it is enough on its own. Safe to run more than once.
ALTER TABLE lead_attachments ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'reference';
ALTER TABLE lead_attachments DROP CONSTRAINT IF EXISTS lead_attachments_kind_chk;
ALTER TABLE lead_attachments ADD CONSTRAINT lead_attachments_kind_chk CHECK (kind IN ('design','fabric','lace','finished','reference'));
ALTER TABLE materials ADD COLUMN IF NOT EXISTS image_path VARCHAR(255) NULL;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS image_mime VARCHAR(80) NULL;
