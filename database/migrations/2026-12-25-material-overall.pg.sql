-- Fabric / lace on an order can be for the whole outfit ("Overall"), not only one piece.
ALTER TABLE lead_materials DROP CONSTRAINT IF EXISTS lead_materials_piece_check;
ALTER TABLE lead_materials ADD CONSTRAINT lead_materials_piece_check
  CHECK (piece IN ('overall','shirt','bottom','dupatta','other'));
