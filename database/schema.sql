-- =====================================================================
--  Reejh Closet — Boutique Management System
--  Database schema (MySQL 8.0+ / MariaDB 10.6+)
--  Run:  mysql -uroot < schema.sql   then   mysql -uroot reejhcloset < seed.sql
-- =====================================================================

CREATE DATABASE IF NOT EXISTS reejhcloset
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE reejhcloset;

SET NAMES utf8mb4;
SET time_zone = '+05:30';
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. ACCESS: roles, permissions, users, sessions
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS roles;
CREATE TABLE roles (
  id          TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(20)  NOT NULL UNIQUE,          -- owner | manager | staff
  name        VARCHAR(50)  NOT NULL,
  description VARCHAR(255) NULL,
  is_system   TINYINT(1)   NOT NULL DEFAULT 1        -- system roles cannot be deleted
) ENGINE=InnoDB;

DROP TABLE IF EXISTS permissions;
CREATE TABLE permissions (
  id      SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code    VARCHAR(50)  NOT NULL UNIQUE,              -- e.g. leads.update
  module  VARCHAR(30)  NOT NULL,                     -- leads, customers, stock ...
  name    VARCHAR(100) NOT NULL,
  sort    SMALLINT     NOT NULL DEFAULT 0
) ENGINE=InnoDB;

DROP TABLE IF EXISTS role_permissions;
CREATE TABLE role_permissions (
  role_id       TINYINT UNSIGNED  NOT NULL,
  permission_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id)       REFERENCES roles(id)       ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

DROP TABLE IF EXISTS users;
CREATE TABLE users (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id              TINYINT UNSIGNED NOT NULL,
  name                 VARCHAR(100) NOT NULL,
  username             VARCHAR(50)  NOT NULL UNIQUE,
  phone                VARCHAR(20)  NULL,
  email                VARCHAR(150) NULL,
  password_hash        VARCHAR(255) NOT NULL,
  is_active            TINYINT(1)   NOT NULL DEFAULT 1,
  must_change_password TINYINT(1)   NOT NULL DEFAULT 0,
  last_login_at        DATETIME     NULL,
  created_by           INT UNSIGNED NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at           DATETIME     NULL,
  KEY idx_users_role (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

-- Per-user override on top of the role (Owner can grant/revoke one permission for one person)
DROP TABLE IF EXISTS user_permissions;
CREATE TABLE user_permissions (
  user_id       INT UNSIGNED      NOT NULL,
  permission_id SMALLINT UNSIGNED NOT NULL,
  allow         TINYINT(1)        NOT NULL,          -- 1 = grant, 0 = revoke
  PRIMARY KEY (user_id, permission_id),
  CONSTRAINT fk_up_user FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE CASCADE,
  CONSTRAINT fk_up_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

DROP TABLE IF EXISTS refresh_tokens;
CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  token_hash  CHAR(64)     NOT NULL UNIQUE,          -- sha256 of the token, never the token itself
  user_agent  VARCHAR(255) NULL,
  ip          VARCHAR(45)  NULL,
  expires_at  DATETIME     NOT NULL,
  revoked_at  DATETIME     NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rt_user (user_id),
  CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. SETTINGS & COUNTERS
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS settings;
CREATE TABLE settings (
  `key`       VARCHAR(60)  PRIMARY KEY,
  `value`     TEXT         NULL,
  description VARCHAR(255) NULL,
  updated_by  INT UNSIGNED NULL,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Gap-free, never-repeating LS numbers (locked row inside the insert transaction)
DROP TABLE IF EXISTS counters;
CREATE TABLE counters (
  name       VARCHAR(30)  PRIMARY KEY,               -- 'lead'
  prefix     VARCHAR(10)  NOT NULL,                  -- 'LS-'
  next_value INT UNSIGNED NOT NULL DEFAULT 1,
  pad        TINYINT UNSIGNED NOT NULL DEFAULT 4     -- LS-0001
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. CATALOGUE: collections, product categories, stages, measurement fields
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS collections;
CREATE TABLE collections (
  id    TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code  VARCHAR(20) NOT NULL UNIQUE,                 -- adult | kids
  name  VARCHAR(50) NOT NULL,
  sort  TINYINT     NOT NULL DEFAULT 0
) ENGINE=InnoDB;

DROP TABLE IF EXISTS product_categories;
CREATE TABLE product_categories (
  id              SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  collection_id   TINYINT UNSIGNED NOT NULL,
  name            VARCHAR(80) NOT NULL,
  has_custom_type TINYINT(1)  NOT NULL DEFAULT 0,    -- "Others" / "Special items" ask for a Type
  sort            SMALLINT    NOT NULL DEFAULT 0,
  is_active       TINYINT(1)  NOT NULL DEFAULT 1,
  created_by      INT UNSIGNED NULL,
  created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at      DATETIME    NULL,
  UNIQUE KEY uq_cat (collection_id, name),
  CONSTRAINT fk_cat_coll FOREIGN KEY (collection_id) REFERENCES collections(id)
) ENGINE=InnoDB;

DROP TABLE IF EXISTS stages;
CREATE TABLE stages (
  id           TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code         VARCHAR(30) NOT NULL UNIQUE,
  name         VARCHAR(60) NOT NULL,
  sort         TINYINT     NOT NULL,
  has_tracking TINYINT(1)  NOT NULL DEFAULT 0,       -- Shipping stage asks for tracking id
  color        CHAR(7)     NULL,
  is_active    TINYINT(1)  NOT NULL DEFAULT 1
) ENGINE=InnoDB;

DROP TABLE IF EXISTS measurement_fields;
CREATE TABLE measurement_fields (
  id            SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  section       ENUM('shirt','bottom','dupatta','other') NOT NULL,
  code          VARCHAR(40)  NOT NULL UNIQUE,
  label         VARCHAR(80)  NOT NULL,
  input_type    ENUM('number','yesno','text','select','longtext') NOT NULL DEFAULT 'number',
  options       JSON         NULL,                   -- for 'select'
  unit          VARCHAR(10)  NULL,                   -- 'in'
  collection_id TINYINT UNSIGNED NULL,               -- NULL = Adult + Kids
  sort          SMALLINT     NOT NULL DEFAULT 0,
  is_system     TINYINT(1)   NOT NULL DEFAULT 0,     -- seeded fields: can be hidden, not deleted
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_by    INT UNSIGNED NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mf_section (section, sort),
  CONSTRAINT fk_mf_coll FOREIGN KEY (collection_id) REFERENCES collections(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. CUSTOMERS & LEADS
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS customers;
CREATE TABLE customers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  NOT NULL,
  alt_phone   VARCHAR(20)  NULL,
  email       VARCHAR(150) NULL,
  city        VARCHAR(80)  NULL,
  address     VARCHAR(500) NULL,
  notes       TEXT         NULL,
  created_by  INT UNSIGNED NULL,
  updated_by  INT UNSIGNED NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME     NULL,
  UNIQUE KEY uq_customer_phone (phone),              -- prevents duplicate customers
  KEY idx_customer_name (name),
  KEY idx_customer_city (city)
) ENGINE=InnoDB;

DROP TABLE IF EXISTS leads;
CREATE TABLE leads (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_no              VARCHAR(20)  NOT NULL UNIQUE, -- auto: LS-0001 (trigger)
  customer_id          INT UNSIGNED NOT NULL,
  collection_id        TINYINT UNSIGNED NOT NULL,
  category_id          SMALLINT UNSIGNED NOT NULL,
  custom_type          VARCHAR(100) NULL,            -- when category has_custom_type
  package_items        VARCHAR(500) NULL,            -- e.g. "Suit + Dupatta + 2 Pants"
  description          TEXT         NULL,
  enquiry_date         DATE         NULL,
  order_date           DATE         NULL,            -- order confirmation
  delivery_date        DATE         NULL,
  shipping_city        VARCHAR(80)  NULL,
  status               ENUM('enquiry','confirmed','in_production','ready','shipped','delivered','cancelled')
                                    NOT NULL DEFAULT 'enquiry',
  current_stage_id     TINYINT UNSIGNED NULL,
  assigned_to          INT UNSIGNED NULL,            -- manager
  total_amount         DECIMAL(10,2) NULL,           -- price agreed with the customer (owner only)
  notes                TEXT         NULL,
  copied_from_lead_id  INT UNSIGNED NULL,            -- "reuse as new lead"
  closed_at            DATETIME     NULL,            -- owner closed the lead after the final payment
  closed_by            INT UNSIGNED NULL,
  created_by           INT UNSIGNED NULL,
  updated_by           INT UNSIGNED NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at           DATETIME     NULL,
  KEY idx_leads_customer (customer_id),
  KEY idx_leads_status   (status, delivery_date),
  KEY idx_leads_delivery (delivery_date),
  KEY idx_leads_stage    (current_stage_id),
  KEY idx_leads_assigned (assigned_to),
  CONSTRAINT fk_leads_customer FOREIGN KEY (customer_id)         REFERENCES customers(id),
  CONSTRAINT fk_leads_coll     FOREIGN KEY (collection_id)       REFERENCES collections(id),
  CONSTRAINT fk_leads_cat      FOREIGN KEY (category_id)         REFERENCES product_categories(id),
  CONSTRAINT fk_leads_stage    FOREIGN KEY (current_stage_id)    REFERENCES stages(id),
  CONSTRAINT fk_leads_assigned FOREIGN KEY (assigned_to)         REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_copied   FOREIGN KEY (copied_from_lead_id) REFERENCES leads(id) ON DELETE SET NULL
) ENGINE=InnoDB;

DROP TABLE IF EXISTS lead_stages;
CREATE TABLE lead_stages (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id      INT UNSIGNED     NOT NULL,
  stage_id     TINYINT UNSIGNED NOT NULL,
  status       ENUM('pending','in_progress','done','skipped') NOT NULL DEFAULT 'pending',
  started_at   DATETIME     NULL,
  completed_at DATETIME     NULL,                    -- "date of updation" for each stage
  tracking_no  VARCHAR(100) NULL,                    -- Shipping
  courier      VARCHAR(80)  NULL,
  note         VARCHAR(500) NULL,
  alert_sent_at DATETIME   NULL,                    -- step alert emailed (stuck for N hours)
  verified_by  INT UNSIGNED NULL,                    -- ticked "verified all comments / notes" when completing
  verified_at  DATETIME     NULL,
  updated_by   INT UNSIGNED NULL,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lead_stage (lead_id, stage_id),
  CONSTRAINT fk_ls_lead  FOREIGN KEY (lead_id)  REFERENCES leads(id)  ON DELETE CASCADE,
  CONSTRAINT fk_ls_stage FOREIGN KEY (stage_id) REFERENCES stages(id)
) ENGINE=InnoDB;

-- "Checked" ticks on a lead's notes, measurements and colours (item_key carries a hash of the text,
-- so editing the text clears the tick)
DROP TABLE IF EXISTS lead_checks;
CREATE TABLE lead_checks (
  lead_id    INT UNSIGNED NOT NULL,
  item_key   VARCHAR(80)  NOT NULL,
  checked_by INT UNSIGNED NULL,
  checked_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lead_id, item_key),
  CONSTRAINT fk_lck_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

DROP TABLE IF EXISTS lead_measurements;
CREATE TABLE lead_measurements (
  lead_id    INT UNSIGNED      NOT NULL,
  field_id   SMALLINT UNSIGNED NOT NULL,
  value      TEXT              NULL,                 -- number, 'yes'/'no', text or long spec
  updated_by INT UNSIGNED      NULL,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (lead_id, field_id),
  CONSTRAINT fk_lm_lead  FOREIGN KEY (lead_id)  REFERENCES leads(id) ON DELETE CASCADE,
  CONSTRAINT fk_lm_field FOREIGN KEY (field_id) REFERENCES measurement_fields(id)
) ENGINE=InnoDB;

DROP TABLE IF EXISTS lead_colors;
CREATE TABLE lead_colors (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id     INT UNSIGNED NOT NULL,
  piece       ENUM('shirt','bottom','dupatta','contrast','other') NOT NULL,
  color_name  VARCHAR(80)  NULL,
  color_code  VARCHAR(40)  NULL,                     -- shade card no. or hex
  description VARCHAR(500) NULL,
  sort        TINYINT      NOT NULL DEFAULT 0,
  KEY idx_lc_lead (lead_id),
  CONSTRAINT fk_lc_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- PDF §7 design specifications (one row per lead)
DROP TABLE IF EXISTS lead_design;
CREATE TABLE lead_design (
  lead_id                  INT UNSIGNED PRIMARY KEY,
  outfit_description       TEXT NULL,
  neck_design              TEXT NULL,
  sleeve_design            TEXT NULL,
  bottom_style             TEXT NULL,
  dupatta_details          TEXT NULL,
  embroidery_details       TEXT NULL,               -- hand / machine work
  lace_details             TEXT NULL,
  fabric_specs             TEXT NULL,
  stitching_instructions   TEXT NULL,
  additional_customization TEXT NULL,
  updated_by               INT UNSIGNED NULL,
  updated_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ld_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

DROP TABLE IF EXISTS lead_attachments;
CREATE TABLE lead_attachments (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id       INT UNSIGNED NOT NULL,
  file_path     VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NULL,
  mime          VARCHAR(80)  NULL,
  size_bytes    INT UNSIGNED NULL,
  caption       VARCHAR(255) NULL,
  kind          VARCHAR(20)  NOT NULL DEFAULT 'reference',   -- design / fabric / lace (what the customer finalised) / finished (completed outfit) / reference
  uploaded_by   INT UNSIGNED NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_la_lead (lead_id),
  CONSTRAINT fk_la_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Payments received on an order: advance, part and final (owner only)
DROP TABLE IF EXISTS lead_payments;
CREATE TABLE lead_payments (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id    INT UNSIGNED  NOT NULL,
  amount     DECIMAL(10,2) NOT NULL,
  kind       VARCHAR(10)   NOT NULL DEFAULT 'part',   -- advance / part / final
  paid_on    DATE          NOT NULL,
  method     VARCHAR(10)   NOT NULL DEFAULT 'cash',   -- cash / online (upi, card, bank, other kept for old rows)
  reference  VARCHAR(100)  NULL,
  note       VARCHAR(255)  NULL,
  user_id    INT UNSIGNED  NULL,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lp_lead (lead_id),
  KEY idx_lp_paid (paid_on),
  CONSTRAINT fk_lp_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. INVENTORY: fabric + lace in one engine
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS material_categories;
CREATE TABLE material_categories (
  id         SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind       ENUM('fabric','lace') NOT NULL,
  name       VARCHAR(80) NOT NULL,
  sort       SMALLINT    NOT NULL DEFAULT 0,
  is_active  TINYINT(1)  NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME    NULL,
  UNIQUE KEY uq_mc (kind, name)
) ENGINE=InnoDB;

DROP TABLE IF EXISTS materials;
CREATE TABLE materials (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind        ENUM('fabric','lace') NOT NULL,
  category_id SMALLINT UNSIGNED NULL,
  name        VARCHAR(120) NOT NULL,                 -- Fabric Type / Lace Name
  sub_type    VARCHAR(80)  NULL,                     -- Lace Type, fabric variant
  color       VARCHAR(60)  NULL,
  unit        ENUM('metre','piece') NOT NULL DEFAULT 'metre',
  min_qty     DECIMAL(10,2) NOT NULL DEFAULT 0,      -- low-stock alert level
  rate        DECIMAL(10,2) NULL,                    -- optional purchase rate per unit
  notes       TEXT          NULL,
  image_path  VARCHAR(255)  NULL,                    -- optional photo of the fabric / lace
  image_mime  VARCHAR(80)   NULL,
  is_active   TINYINT(1)    NOT NULL DEFAULT 1,
  created_by  INT UNSIGNED  NULL,
  updated_by  INT UNSIGNED  NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME      NULL,
  UNIQUE KEY uq_material (kind, name, sub_type, color),
  KEY idx_mat_cat (category_id),
  CONSTRAINT fk_mat_cat FOREIGN KEY (category_id) REFERENCES material_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Fabric / lining / lace planned for an order (links order ↔ stock)
DROP TABLE IF EXISTS lead_materials;
CREATE TABLE lead_materials (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id     INT UNSIGNED NOT NULL,
  material_id INT UNSIGNED NULL,                     -- NULL = not from stock (e.g. customer's own cloth)
  purpose     ENUM('fabric','lining','lace') NOT NULL,
  piece       ENUM('overall','shirt','bottom','dupatta','other') NOT NULL DEFAULT 'shirt',
  description VARCHAR(255) NULL,                     -- free text "Fabric Type and Meters"
  qty         DECIMAL(10,2) NOT NULL DEFAULT 0,
  unit        ENUM('metre','piece') NOT NULL DEFAULT 'metre',
  status      ENUM('planned','reserved','used','returned','cancelled') NOT NULL DEFAULT 'planned',
  created_by  INT UNSIGNED NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_lmat_lead (lead_id),
  KEY idx_lmat_mat  (material_id),
  CONSTRAINT fk_lmat_lead FOREIGN KEY (lead_id)     REFERENCES leads(id) ON DELETE CASCADE,
  CONSTRAINT fk_lmat_mat  FOREIGN KEY (material_id) REFERENCES materials(id)
) ENGINE=InnoDB;

-- Append-only ledger. Never UPDATE/DELETE rows: correct with ADJUST_* or void (Owner).
--  + OPENING, PURCHASE, RETURN, ADJUST_IN        − USE, REMOVE, ADJUST_OUT
--  reserved = RESERVE − UNRESERVE  (when reserved cloth is cut: post UNRESERVE + USE)
DROP TABLE IF EXISTS stock_transactions;
CREATE TABLE stock_transactions (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  material_id      INT UNSIGNED NOT NULL,
  txn_type         ENUM('OPENING','PURCHASE','RETURN','ADJUST_IN','USE','REMOVE','ADJUST_OUT','RESERVE','UNRESERVE') NOT NULL,
  qty              DECIMAL(10,2) NOT NULL,
  txn_date         DATE          NOT NULL,
  lead_id          INT UNSIGNED  NULL,
  lead_material_id INT UNSIGNED  NULL,
  supplier         VARCHAR(120)  NULL,
  note             VARCHAR(500)  NULL,
  user_id          INT UNSIGNED  NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  voided_at        DATETIME      NULL,
  voided_by        INT UNSIGNED  NULL,
  void_reason      VARCHAR(255)  NULL,
  KEY idx_st_mat_date (material_id, txn_date),
  KEY idx_st_date     (txn_date),
  KEY idx_st_lead     (lead_id),
  CONSTRAINT chk_st_qty CHECK (qty > 0),
  CONSTRAINT fk_st_mat   FOREIGN KEY (material_id)      REFERENCES materials(id),
  CONSTRAINT fk_st_lead  FOREIGN KEY (lead_id)          REFERENCES leads(id)          ON DELETE SET NULL,
  CONSTRAINT fk_st_lmat  FOREIGN KEY (lead_material_id) REFERENCES lead_materials(id) ON DELETE SET NULL,
  CONSTRAINT fk_st_user  FOREIGN KEY (user_id)          REFERENCES users(id)          ON DELETE SET NULL
) ENGINE=InnoDB;

-- Nightly snapshot (cron) for the Daily Stock Report
DROP TABLE IF EXISTS stock_daily;
CREATE TABLE stock_daily (
  material_id INT UNSIGNED  NOT NULL,
  snap_date   DATE          NOT NULL,
  opening     DECIMAL(12,2) NOT NULL DEFAULT 0,      -- closing of the previous day
  added       DECIMAL(12,2) NOT NULL DEFAULT 0,
  returned    DECIMAL(12,2) NOT NULL DEFAULT 0,
  used        DECIMAL(12,2) NOT NULL DEFAULT 0,
  removed     DECIMAL(12,2) NOT NULL DEFAULT 0,
  adjusted    DECIMAL(12,2) NOT NULL DEFAULT 0,      -- net
  closing     DECIMAL(12,2) NOT NULL DEFAULT 0,
  reserved    DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (material_id, snap_date),
  KEY idx_sd_date (snap_date),
  CONSTRAINT fk_sd_mat FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5b. PUBLIC WEBSITE (managed from the CRM)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS site_settings;
CREATE TABLE site_settings (
  skey       VARCHAR(60)  NOT NULL PRIMARY KEY,           -- text key, or img_<slot> = site_images.id
  value      TEXT         NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_images;
CREATE TABLE site_images (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  file_path     VARCHAR(255) NOT NULL,
  mime          VARCHAR(80)  NOT NULL,
  width         INT          NULL,
  height        INT          NULL,
  size_bytes    INT UNSIGNED NULL,
  original_name VARCHAR(255) NULL,
  created_by    INT UNSIGNED NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_gallery;
CREATE TABLE site_gallery (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id     INT UNSIGNED NULL UNIQUE,                   -- the finished order it shows (NULL = added by hand)
  title       VARCHAR(150) NOT NULL,
  description TEXT         NULL,
  collection  VARCHAR(10)  NOT NULL DEFAULT 'adult',      -- adult | kids
  category    VARCHAR(80)  NULL,
  photos      TEXT         NOT NULL,                      -- JSON list: "a12" = order photo, "s5" = website picture
  is_live     TINYINT(1)   NOT NULL DEFAULT 1,
  sort        INT          NOT NULL DEFAULT 0,
  approved_by INT UNSIGNED NULL,
  approved_at DATETIME     NULL,
  created_by  INT UNSIGNED NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sg_live (is_live, sort)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_enquiries;
CREATE TABLE site_enquiries (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  NOT NULL,
  email       VARCHAR(150) NULL,
  collection  VARCHAR(10)  NULL,
  category_id INT UNSIGNED NULL,
  needed_by   DATE         NULL,
  message     TEXT         NULL,
  ip          VARCHAR(45)  NULL,
  lead_id     INT UNSIGNED NULL,
  customer_id INT UNSIGNED NULL,
  status      VARCHAR(10)  NOT NULL DEFAULT 'new',        -- new | seen
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_se_ip (ip, created_at),
  KEY idx_se_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_products;
CREATE TABLE site_products (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(150)  NOT NULL,
  category_id INT UNSIGNED  NULL,                         -- site_categories: main category (Suits, Jutti, Accessories)
  sub_id      INT UNSIGNED  NULL,                         -- site_categories: subcategory
  occasion    VARCHAR(20)   NULL,                         -- bridal | wedding | festive | summer | winter
  price       DECIMAL(10,2) NOT NULL DEFAULT 0,           -- ₹; 0 = "price on request"
  was_price   DECIMAL(10,2) NULL,                         -- original price, shown struck through (sale)
  badge       VARCHAR(30)   NULL,                         -- New, Bestseller …
  description TEXT          NULL,
  photos      TEXT          NOT NULL,                     -- JSON list of site_images ids, first = cover
  is_live     TINYINT(1)    NOT NULL DEFAULT 1,
  sort        INT           NOT NULL DEFAULT 0,
  created_by  INT UNSIGNED  NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sp_live (is_live, sort),
  KEY idx_sp_cat (category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_videos;
CREATE TABLE site_videos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind        VARCHAR(12)   NOT NULL,                     -- upload | instagram | youtube
  placement   VARCHAR(10)   NOT NULL DEFAULT 'reel',      -- hero (top of the page) | reel | film (full-length)
  title       VARCHAR(150)  NULL,
  url         VARCHAR(500)  NULL,                         -- Instagram / YouTube link
  file_path   VARCHAR(255)  NULL,                         -- uploaded video file (uploads/ or storage)
  mime        VARCHAR(40)   NULL,
  size_bytes  INT UNSIGNED  NULL,
  poster_id   INT UNSIGNED  NULL,                         -- site_images: cover photo
  product_id  INT UNSIGNED  NULL,                         -- site_products: "Shop this look"
  is_live     TINYINT(1)    NOT NULL DEFAULT 1,
  sort        INT           NOT NULL DEFAULT 0,
  created_by  INT UNSIGNED  NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sv_live (placement, is_live, sort)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS site_categories;
CREATE TABLE site_categories (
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


-- ---------------------------------------------------------------------
-- 6. ALERTS & AUDIT
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS notifications;
CREATE TABLE notifications (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NULL,                      -- NULL = everyone with the matching permission
  type       ENUM('low_stock','delivery_due','delivery_overdue','system') NOT NULL,
  ref_type   VARCHAR(30)  NULL,                      -- 'material' | 'lead'
  ref_id     INT UNSIGNED NULL,
  dedupe_key VARCHAR(80)  NULL UNIQUE,               -- e.g. 'low_stock:12:2026-12-19'
  title      VARCHAR(150) NOT NULL,
  body       VARCHAR(500) NULL,
  is_read    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, is_read)
) ENGINE=InnoDB;

DROP TABLE IF EXISTS audit_log;
CREATE TABLE audit_log (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NULL,
  entity     VARCHAR(40)  NOT NULL,                  -- 'lead', 'customer', 'material' ...
  entity_id  INT UNSIGNED NULL,
  action     ENUM('create','update','delete','restore','purge','login','logout','export','print','void') NOT NULL,
  summary    VARCHAR(255) NULL,                      -- "Stage 'Dye' marked done"
  old_values JSON         NULL,
  new_values JSON         NULL,
  ip         VARCHAR(45)  NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_entity (entity, entity_id),
  KEY idx_audit_user   (user_id, created_at),
  KEY idx_audit_date   (created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- 7. TRIGGERS
-- =====================================================================
DELIMITER $$

-- Auto LS number + start at first stage
DROP TRIGGER IF EXISTS trg_leads_before_insert $$
CREATE TRIGGER trg_leads_before_insert BEFORE INSERT ON leads
FOR EACH ROW
BEGIN
  DECLARE v_prefix VARCHAR(10);
  DECLARE v_next   INT UNSIGNED;
  DECLARE v_pad    TINYINT UNSIGNED;

  IF NEW.lead_no IS NULL OR NEW.lead_no = '' THEN
    SELECT prefix, next_value, pad INTO v_prefix, v_next, v_pad
      FROM counters WHERE name = 'lead' FOR UPDATE;
    UPDATE counters SET next_value = next_value + 1 WHERE name = 'lead';
    SET NEW.lead_no = CONCAT(v_prefix, LPAD(v_next, v_pad, '0'));
  END IF;

  IF NEW.current_stage_id IS NULL THEN
    SET NEW.current_stage_id = (SELECT id FROM stages WHERE is_active = 1 ORDER BY sort LIMIT 1);
  END IF;
END $$

-- Create the 7 stage rows for every new lead
DROP TRIGGER IF EXISTS trg_leads_after_insert $$
CREATE TRIGGER trg_leads_after_insert AFTER INSERT ON leads
FOR EACH ROW
BEGIN
  INSERT INTO lead_stages (lead_id, stage_id, status)
  SELECT NEW.id, s.id, 'pending' FROM stages s WHERE s.is_active = 1;
END $$

-- Stock ledger is append-only: only the void columns may change, rows never deleted
DROP TRIGGER IF EXISTS trg_stock_no_update $$
CREATE TRIGGER trg_stock_no_update BEFORE UPDATE ON stock_transactions
FOR EACH ROW
BEGIN
  IF NOT (NEW.material_id <=> OLD.material_id AND NEW.txn_type <=> OLD.txn_type
          AND NEW.qty <=> OLD.qty AND NEW.txn_date <=> OLD.txn_date
          AND NEW.user_id <=> OLD.user_id AND NEW.created_at <=> OLD.created_at) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Stock transactions are append-only. Post an ADJUST entry or void the row.';
  END IF;
END $$

DROP TRIGGER IF EXISTS trg_stock_no_delete $$
CREATE TRIGGER trg_stock_no_delete BEFORE DELETE ON stock_transactions
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Stock transactions cannot be deleted. Void the row instead.';
END $$

-- =====================================================================
-- 8. STORED PROCEDURE: nightly stock snapshot (call from cron)
--    CALL sp_snapshot_stock(CURDATE());
-- =====================================================================
DROP PROCEDURE IF EXISTS sp_snapshot_stock $$
CREATE PROCEDURE sp_snapshot_stock(IN p_date DATE)
BEGIN
  REPLACE INTO stock_daily
    (material_id, snap_date, opening, added, returned, used, removed, adjusted, closing, reserved)
  SELECT
    m.id, p_date,
    COALESCE(SUM(CASE WHEN t.txn_date <  p_date THEN
      CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty
           WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT')              THEN -t.qty ELSE 0 END END),0),
    COALESCE(SUM(CASE WHEN t.txn_date = p_date AND t.txn_type IN ('OPENING','PURCHASE') THEN t.qty END),0),
    COALESCE(SUM(CASE WHEN t.txn_date = p_date AND t.txn_type = 'RETURN' THEN t.qty END),0),
    COALESCE(SUM(CASE WHEN t.txn_date = p_date AND t.txn_type = 'USE'    THEN t.qty END),0),
    COALESCE(SUM(CASE WHEN t.txn_date = p_date AND t.txn_type = 'REMOVE' THEN t.qty END),0),
    COALESCE(SUM(CASE WHEN t.txn_date = p_date AND t.txn_type = 'ADJUST_IN'  THEN t.qty
                      WHEN t.txn_date = p_date AND t.txn_type = 'ADJUST_OUT' THEN -t.qty END),0),
    COALESCE(SUM(CASE WHEN t.txn_date <= p_date THEN
      CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty
           WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT')              THEN -t.qty ELSE 0 END END),0),
    COALESCE(SUM(CASE WHEN t.txn_date <= p_date THEN
      CASE WHEN t.txn_type = 'RESERVE' THEN t.qty WHEN t.txn_type = 'UNRESERVE' THEN -t.qty ELSE 0 END END),0)
  FROM materials m
  LEFT JOIN stock_transactions t ON t.material_id = m.id AND t.voided_at IS NULL
  WHERE m.deleted_at IS NULL
  GROUP BY m.id;
END $$

DELIMITER ;

-- =====================================================================
-- 9. VIEWS
-- =====================================================================

-- Live stock sheet (fabric + lace). Filter by kind in the app.
CREATE OR REPLACE VIEW v_material_stock AS
SELECT
  m.id, m.kind, m.name, m.sub_type, m.color, m.unit, m.min_qty, m.is_active,
  c.id   AS category_id,
  c.name AS category,
  COALESCE(SUM(CASE WHEN t.txn_type = 'OPENING'    THEN t.qty END),0) AS opening_stock,
  COALESCE(SUM(CASE WHEN t.txn_type = 'PURCHASE'   THEN t.qty END),0) AS stock_added,
  COALESCE(SUM(CASE WHEN t.txn_type = 'RETURN'     THEN t.qty END),0) AS stock_returned,
  COALESCE(SUM(CASE WHEN t.txn_type = 'USE'        THEN t.qty END),0) AS stock_used,
  COALESCE(SUM(CASE WHEN t.txn_type = 'REMOVE'     THEN t.qty END),0) AS stock_removed,
  COALESCE(SUM(CASE WHEN t.txn_type = 'ADJUST_IN'  THEN t.qty
                    WHEN t.txn_type = 'ADJUST_OUT' THEN -t.qty END),0) AS stock_adjusted,
  COALESCE(SUM(CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty
                    WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT')              THEN -t.qty END),0) AS available_stock,
  COALESCE(SUM(CASE WHEN t.txn_type = 'RESERVE'   THEN t.qty
                    WHEN t.txn_type = 'UNRESERVE' THEN -t.qty END),0) AS reserved_stock,
  COALESCE(SUM(CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty
                    WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT','RESERVE')    THEN -t.qty
                    WHEN t.txn_type = 'UNRESERVE'                                 THEN t.qty END),0) AS free_stock,
  GREATEST(m.updated_at, COALESCE(MAX(t.created_at), m.updated_at)) AS last_updated
FROM materials m
LEFT JOIN material_categories c ON c.id = m.category_id
LEFT JOIN stock_transactions  t ON t.material_id = m.id AND t.voided_at IS NULL
WHERE m.deleted_at IS NULL
GROUP BY m.id, c.id;

-- Low stock list (dashboard + alerts)
CREATE OR REPLACE VIEW v_low_stock AS
SELECT * FROM v_material_stock
WHERE is_active = 1 AND min_qty > 0 AND available_stock <= min_qty;

-- Inventory dashboard totals per kind
CREATE OR REPLACE VIEW v_stock_totals AS
SELECT
  kind,
  COUNT(DISTINCT category_id)                                  AS categories,
  COUNT(*)                                                     AS items,
  SUM(CASE WHEN unit = 'metre' THEN available_stock ELSE 0 END) AS available_metres,
  SUM(CASE WHEN unit = 'piece' THEN available_stock ELSE 0 END) AS available_pieces,
  SUM(stock_used)                                              AS total_consumed,
  SUM(CASE WHEN available_stock <= min_qty AND min_qty > 0 THEN 1 ELSE 0 END) AS low_stock_items
FROM v_material_stock
GROUP BY kind;

-- Daily additions / deductions computed live from the ledger
CREATE OR REPLACE VIEW v_stock_daily_movement AS
SELECT
  t.txn_date, m.kind, m.id AS material_id, m.name, m.unit,
  SUM(CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty ELSE 0 END) AS qty_in,
  SUM(CASE WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT')              THEN t.qty ELSE 0 END) AS qty_out
FROM stock_transactions t
JOIN materials m ON m.id = t.material_id
WHERE t.voided_at IS NULL
GROUP BY t.txn_date, m.id;

-- Leads list / search / dashboard
CREATE OR REPLACE VIEW v_leads AS
SELECT
  l.id, l.lead_no, l.status, l.enquiry_date, l.order_date, l.delivery_date, l.shipping_city,
  l.custom_type, l.package_items, l.assigned_to, l.created_at, l.updated_at,
  DATEDIFF(l.delivery_date, CURDATE())                         AS days_to_delivery,
  CASE
    WHEN l.status IN ('delivered','shipped','cancelled') OR l.delivery_date IS NULL THEN 'none'
    WHEN l.delivery_date <  CURDATE()                        THEN 'overdue'
    WHEN l.delivery_date <= CURDATE() + INTERVAL 3 DAY       THEN 'due_soon'
    ELSE 'ok'
  END                                                          AS delivery_flag,
  c.id   AS customer_id, c.name AS customer_name, c.phone AS customer_phone, c.city AS customer_city,
  co.code AS collection, pc.name AS category,
  s.id   AS stage_id, s.name AS stage_name, s.sort AS stage_sort,
  u.name AS assigned_name
FROM leads l
JOIN customers c           ON c.id  = l.customer_id
JOIN collections co        ON co.id = l.collection_id
JOIN product_categories pc ON pc.id = l.category_id
LEFT JOIN stages s         ON s.id  = l.current_stage_id
LEFT JOIN users u          ON u.id  = l.assigned_to
WHERE l.deleted_at IS NULL;
