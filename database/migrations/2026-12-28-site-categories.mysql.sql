-- Website shop categories: main categories (Suits, Jutti, Accessories) and their subcategories,
-- managed in the CRM under Website → Categories. Safe to run twice.
CREATE TABLE IF NOT EXISTS site_categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id   INT UNSIGNED NULL,                          -- NULL = main category (Suits, Jutti, Accessories)
  name        VARCHAR(80)  NOT NULL,
  description VARCHAR(255) NULL,
  image_id    INT UNSIGNED NULL,                          -- site_images.id: the tile photo of a main category
  sort        INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sc_parent (parent_id, sort)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- starting categories (rename, hide or delete them in the CRM)
INSERT INTO site_categories (name, sort) SELECT 'Suits', 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM site_categories WHERE parent_id IS NULL AND name = 'Suits');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Suit sets', 1 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Suits' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Suit sets');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Anarkali', 2 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Suits' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Anarkali');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Sharara & Gharara', 3 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Suits' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Sharara & Gharara');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Lehenga', 4 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Suits' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Lehenga');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Co-ord sets', 5 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Suits' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Co-ord sets');
INSERT INTO site_categories (name, sort) SELECT 'Jutti', 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM site_categories WHERE parent_id IS NULL AND name = 'Jutti');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Punjabi Jutti', 1 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Jutti' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Punjabi Jutti');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Bridal Jutti', 2 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Jutti' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Bridal Jutti');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Mojari', 3 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Jutti' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Mojari');
INSERT INTO site_categories (name, sort) SELECT 'Accessories', 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM site_categories WHERE parent_id IS NULL AND name = 'Accessories');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Jewellery', 1 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Accessories' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Jewellery');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Bangles', 2 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Accessories' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Bangles');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Dupattas', 3 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Accessories' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Dupattas');
INSERT INTO site_categories (parent_id, name, sort) SELECT p.id, 'Potli bags', 4 FROM site_categories p WHERE p.parent_id IS NULL AND p.name = 'Accessories' AND NOT EXISTS (SELECT 1 FROM site_categories c WHERE c.parent_id = p.id AND c.name = 'Potli bags');
