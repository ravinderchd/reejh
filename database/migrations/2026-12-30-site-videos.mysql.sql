-- Website videos (CRM → Website → Videos): top-of-page video, reels, full-length films. Safe to run twice.
CREATE TABLE IF NOT EXISTS site_videos (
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
