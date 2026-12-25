-- Fabric / lace on an order can be for the whole outfit ("Overall"), not only one piece.
-- Run once in phpMyAdmin (safe to run again).
ALTER TABLE lead_materials
  MODIFY piece ENUM('overall','shirt','bottom','dupatta','other') NOT NULL DEFAULT 'shirt';
