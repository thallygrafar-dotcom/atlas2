CREATE TABLE IF NOT EXISTS profiles (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  niche VARCHAR(10) NOT NULL DEFAULT 'ED',
  subid VARCHAR(80) NOT NULL,
  flow_type VARCHAR(20) NOT NULL DEFAULT 'bridge',
  bridge_url TEXT NOT NULL,
  destination_type VARCHAR(20) NOT NULL DEFAULT 'vsl',
  vsl_url TEXT NOT NULL,
  affiliate_url TEXT NOT NULL,
  producer_links_json LONGTEXT NULL,
  offer_name VARCHAR(160) NOT NULL DEFAULT 'Oferta',
  tags_json LONGTEXT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  UNIQUE KEY idx_profiles_subid (subid),
  KEY idx_profiles_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_products (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  affiliate_url TEXT NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  UNIQUE KEY idx_saved_products_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  profile_id VARCHAR(36) NOT NULL,
  click_id VARCHAR(160) NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  country VARCHAR(8) NOT NULL DEFAULT 'XX',
  is_bot TINYINT(1) NOT NULL DEFAULT 0,
  dedupe_key VARCHAR(255) NOT NULL,
  metadata LONGTEXT NULL,
  created_at VARCHAR(30) NOT NULL,
  UNIQUE KEY idx_events_dedupe_key (dedupe_key),
  KEY idx_events_profile_type_created (profile_id, event_type, created_at),
  KEY idx_events_click_id (click_id),
  KEY idx_events_country_created (country, created_at),
  CONSTRAINT fk_events_profile FOREIGN KEY (profile_id) REFERENCES profiles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS access_visits (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  profile_id VARCHAR(36) NOT NULL,
  visitor_id VARCHAR(80) NOT NULL,
  click_id VARCHAR(160) NOT NULL,
  country VARCHAR(8) NOT NULL DEFAULT 'XX',
  connection_type VARCHAR(24) NOT NULL DEFAULT 'unknown',
  created_at VARCHAR(30) NOT NULL,
  KEY idx_access_visits_profile_created (profile_id, created_at),
  KEY idx_access_visits_profile_visitor (profile_id, visitor_id),
  KEY idx_access_visits_click (profile_id, click_id),
  CONSTRAINT fk_access_visits_profile FOREIGN KEY (profile_id) REFERENCES profiles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ip_intelligence_cache (
  ip_hash CHAR(64) NOT NULL PRIMARY KEY,
  country VARCHAR(8) NOT NULL DEFAULT 'XX',
  connection_type VARCHAR(24) NOT NULL DEFAULT 'unknown',
  checked_at VARCHAR(30) NOT NULL,
  KEY idx_ip_intelligence_checked (checked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  order_id VARCHAR(160) NOT NULL,
  profile_id VARCHAR(36) NOT NULL,
  click_id VARCHAR(160) NULL,
  product_code VARCHAR(160) NULL,
  country VARCHAR(8) NOT NULL DEFAULT 'XX',
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  order_status VARCHAR(80) NOT NULL DEFAULT 'approved',
  source_platform VARCHAR(40) NOT NULL DEFAULT 'platform',
  metadata LONGTEXT NULL,
  commission_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  conversion_type VARCHAR(80) NOT NULL DEFAULT 'sale',
  is_upsell TINYINT(1) NOT NULL DEFAULT 0,
  parent_order VARCHAR(160) NULL,
  created_at VARCHAR(30) NOT NULL,
  UNIQUE KEY idx_orders_order_id (order_id),
  KEY idx_orders_profile_created (profile_id, created_at),
  CONSTRAINT fk_orders_profile FOREIGN KEY (profile_id) REFERENCES profiles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS telegram_deliveries (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  event_kind VARCHAR(30) NOT NULL,
  reference_id VARCHAR(191) NOT NULL,
  status VARCHAR(30) NOT NULL,
  error VARCHAR(600) NULL,
  created_at VARCHAR(30) NOT NULL,
  KEY idx_telegram_reference (event_kind, reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clicks (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  account VARCHAR(160) NOT NULL,
  platform VARCHAR(80) NOT NULL,
  country VARCHAR(8) NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  KEY idx_clicks_created_at (created_at),
  KEY idx_clicks_account_created_at (account, created_at),
  KEY idx_clicks_country_created_at (country, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
