-- Website products with prices (CRM → Website → Products). Safe to run twice.
CREATE TABLE IF NOT EXISTS site_products (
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
