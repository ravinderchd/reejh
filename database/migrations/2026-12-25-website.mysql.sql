-- Public website managed from the CRM (MySQL / MariaDB: phpMyAdmin → SQL → Go). Safe to run twice.
CREATE TABLE IF NOT EXISTS site_settings (
  skey       VARCHAR(60)  NOT NULL PRIMARY KEY,           -- text key, or img_<slot> = site_images.id
  value      TEXT         NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_images (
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

CREATE TABLE IF NOT EXISTS site_gallery (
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

CREATE TABLE IF NOT EXISTS site_enquiries (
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

-- who may change the website (Owner)
INSERT IGNORE INTO permissions (code, module, name, sort) VALUES
 ('website.manage', 'website', 'Manage the public website (pictures, texts, gallery, enquiries)', 70);
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'website.manage' WHERE r.code = 'owner';
