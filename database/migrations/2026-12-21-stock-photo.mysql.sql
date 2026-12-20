-- Adds an optional photo to each fabric / lace stock item. Run once on an existing MySQL database.
ALTER TABLE materials ADD COLUMN image_path VARCHAR(255) NULL AFTER notes, ADD COLUMN image_mime VARCHAR(80) NULL AFTER image_path;
