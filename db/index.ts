import type { ArchiveReason } from '@/lib/archive-reasons';
import { createPool, type Pool } from 'mysql2/promise';
import type { ExecuteValues, ResultSetHeader, RowDataPacket } from 'mysql2';
import type { FunnelEventType } from '@/lib/config';
import { periodRange, type CustomPeriod, type PeriodKey } from '@/lib/period';

export const UNATTRIBUTED_PROFILE_ID = '00000000-0000-0000-0000-000000000000';

export type ProducerLink = {
  label: string;
  productName: string;
  url: string;
  weight: number;
};

export type Profile = {
  id: string;
  name: string;
  niche: 'ED' | 'WL';
  facebookProfile: string;
  linkDomainId: string;
  subid: string;
  flowType: 'bridge' | 'redirect' | 'vturb';
  bridgeUrl: string;
  destinationType: 'vsl' | 'producer';
  vslUrl: string;
  affiliateUrl: string;
  producerLinks: ProducerLink[];
  geoRedirectEnabled: boolean;
  worldwideUrl: string;
  offerName: string;
  tags: string[];
  active: boolean;
  verificationAt?: string;
  messengerBlockedAt?: string;
  zeroViewsAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type LinkDomain = {
  id: string;
  hostname: string;
  active: boolean;
  createdAt: string;
};

export type SavedProduct = {
  id: string;
  name: string;
  affiliateUrl: string;
  createdAt: string;
  updatedAt: string;
};

export type ProfileInput = Omit<
  Profile,
  'id' | 'active' | 'createdAt' | 'updatedAt'
>;

export type ProfileMetrics = Profile & {
  bridgeViews: number;
  bridgeToVsl: number;
  vslViews: number;
  vslToCheckout: number;
  checkouts: number;
  sales: number;
  commission: number;
  passageRate: number;
  escapeRate: number;
  checkoutRate: number;
  conversionRate: number;
  countries: Array<{ country: string; visitors: number }>;
  accesses: ProfileAccess[];
  trafficSeries: Array<{
    key: string;
    label: string;
    visitors: number;
    vsl: number;
  }>;
};

export type AccessConnectionType =
  | 'normal'
  | 'vpn_proxy'
  | 'datacenter'
  | 'bot'
  | 'unknown';

export type ProfileAccessHistory = {
  visitId: string;
  clickId: string;
  country: string;
  connectionType: AccessConnectionType;
  visitedAt: string;
  bridgeView: boolean;
  bridgeToVsl: boolean;
  checkout: boolean;
  sales: number;
};

export type ProfileAccess = {
  visitorId: string;
  clickId: string;
  accessCount: number;
  country: string;
  connectionType: AccessConnectionType;
  firstSeenAt: string;
  lastSeenAt: string;
  bridgeView: boolean;
  bridgeToVsl: boolean;
  vslView: boolean;
  vslToCheckout: boolean;
  checkout: boolean;
  sales: number;
  commission: number;
  producerVariant: string;
  producerProduct: string;
  history: ProfileAccessHistory[];
};

export type CheckoutRecord = {
  id: string;
  profileId: string;
  profileName: string;
  facebookProfile: string;
  profileSubid: string;
  clickId: string;
  country: string;
  productName: string;
  productCode: string;
  source: string;
  createdAt: string;
};

export type SaleRecord = {
  id: string;
  orderId: string;
  profileId: string;
  profileName: string;
  facebookProfile: string;
  profileSubid: string;
  clickId: string;
  productName: string;
  country: string;
  currency: string;
  orderStatus: string;
  source: string;
  commission: number;
  conversionType: string;
  createdAt: string;
};

export type ActivityData = {
  checkouts: CheckoutRecord[];
  sales: SaleRecord[];
};

export type StoredPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type CheckoutTestRecord = {
  id: string;
  source: 'daily' | 'manual';
  status: 'running' | 'sent' | 'failed';
  telegramSent: boolean;
  pushSent: boolean;
  createdAt: string;
};

export type DashboardData = {
  profiles: ProfileMetrics[];
  archivedProfiles: ProfileMetrics[];
  trafficSeries: Array<{
    key: string;
    label: string;
    visitors: number;
    vsl: number;
  }>;
  topCountries: Array<{
    country: string;
    visitors: number;
    profiles: Array<{
      id: string;
      name: string;
      facebookProfile: string;
      visitors: number;
      active: boolean;
    }>;
  }>;
  monthlySales: Array<{
    date: string;
    day: number;
    sales: number;
    commission: number;
  }>;
  monthlySalesTotal: number;
  monthlyCommissionTotal: number;
  monthlySellers: Array<{
    id: string;
    name: string;
    facebookProfile: string;
    sales: number;
    commission: number;
  }>;
  unattributedSales: number;
  unattributedCommission: number;
  unattributedVisitors: number;
  unattributedAccesses: ProfileAccess[];
  recentSales: SaleRecord[];
  summary: {
    bridgeViews: number;
    bridgeToVsl: number;
    vslViews: number;
    vslToCheckout: number;
    checkouts: number;
    sales: number;
    commission: number;
    passageRate: number;
    escapeRate: number;
    checkoutRate: number;
    conversionRate: number;
  };
  comparison: {
    bridgeViews: number;
    bridgeToVsl: number;
    checkouts: number;
    sales: number;
    commission: number;
  } | null;
};

export type ReportDay = {
  date: string;
  label: string;
  visitors: number;
  passage: number;
  passageRate: number;
};

export type PageReport = {
  id: string;
  name: string;
  niche: 'ED' | 'WL';
  facebookProfile: string;
  offerName: string;
  tags: string[];
  visitors: number;
  passage: number;
  passageRate: number;
  checkouts: number;
  sales: number;
  countries: Array<{ country: string; visitors: number }>;
  days: ReportDay[];
  bestDay: ReportDay | null;
  worstDay: ReportDay | null;
};

export type ReportData = {
  pages: PageReport[];
  summary: {
    pages: number;
    visitors: number;
    passage: number;
    checkouts: number;
    sales: number;
  };
};

type DbRow = RowDataPacket & Record<string, unknown>;

const globalForDatabase = globalThis as typeof globalThis & {
  clickAtlasDatabase?: Pool;
  clickAtlasSchema?: Promise<void>;
};

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS link_domains (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    hostname VARCHAR(253) NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at VARCHAR(30) NOT NULL,
    UNIQUE KEY idx_link_domains_hostname (hostname),
    KEY idx_link_domains_active (active)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS profiles (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    niche VARCHAR(10) NOT NULL DEFAULT 'ED',
    facebook_profile VARCHAR(160) NOT NULL DEFAULT 'Sem grupo',
    link_domain_id VARCHAR(36) NULL,
    subid VARCHAR(80) NOT NULL,
    flow_type VARCHAR(20) NOT NULL DEFAULT 'bridge',
    bridge_url TEXT NOT NULL,
    destination_type VARCHAR(20) NOT NULL DEFAULT 'vsl',
    vsl_url TEXT NOT NULL,
    affiliate_url TEXT NOT NULL,
    producer_links_json LONGTEXT NULL,
    geo_redirect_enabled TINYINT(1) NOT NULL DEFAULT 0,
    worldwide_url TEXT NULL,
    offer_name VARCHAR(160) NOT NULL DEFAULT 'Oferta',
    tags_json LONGTEXT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    UNIQUE KEY idx_profiles_subid (subid),
    KEY idx_profiles_active (active)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS saved_products (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    affiliate_url TEXT NOT NULL,
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    UNIQUE KEY idx_saved_products_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS events (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS access_visits (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS ip_intelligence_cache (
    ip_hash CHAR(64) NOT NULL PRIMARY KEY,
    country VARCHAR(8) NOT NULL DEFAULT 'XX',
    connection_type VARCHAR(24) NOT NULL DEFAULT 'unknown',
    checked_at VARCHAR(30) NOT NULL,
    KEY idx_ip_intelligence_checked (checked_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS orders (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS telegram_deliveries (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    event_kind VARCHAR(30) NOT NULL,
    reference_id VARCHAR(191) NOT NULL,
    status VARCHAR(30) NOT NULL,
    error VARCHAR(600) NULL,
    created_at VARCHAR(30) NOT NULL,
    KEY idx_telegram_reference (event_kind, reference_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint_hash CHAR(64) NOT NULL PRIMARY KEY,
    endpoint TEXT NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS checkout_tests (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    test_key VARCHAR(100) NOT NULL,
    source VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'running',
    telegram_sent TINYINT(1) NOT NULL DEFAULT 0,
    push_sent TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    UNIQUE KEY idx_checkout_tests_key (test_key),
    KEY idx_checkout_tests_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS clicks (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    account VARCHAR(160) NOT NULL,
    platform VARCHAR(80) NOT NULL,
    country VARCHAR(8) NOT NULL,
    created_at VARCHAR(30) NOT NULL,
    KEY idx_clicks_created_at (created_at),
    KEY idx_clicks_account_created_at (account, created_at),
    KEY idx_clicks_country_created_at (country, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

function requiredEnvironment(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`A variável ${name} não foi configurada.`);
  return value;
}

function database() {
  if (!globalForDatabase.clickAtlasDatabase) {
const AIVEN_CA_PEM = `
-----BEGIN CERTIFICATE-----
MIIERDCCAqygAwIBAgIUULBusO/lZ7g6mzRM/K/+riEuwSwwDQYJKoZIhvcNAQEM
BQAwOjE4MDYGA1UEAwwvNjFlZjE3YjktOGJmMS00OWVlLWIwMjMtMTI5NmU1NDkx
OGY3IFByb2plY3QgQ0EwHhcNMjYxMjAxMTkwNTM5WhcNMzYxMTI4MTkwNTM5WjA6
MTgwNgYDVQQDDC82MWVmMTdiOS04YmYxLTQ5ZWUtYjAyMy0xMjk2ZTU0OTE4Zjcg
UHJvamVjdCBDQTCCAaIwDQYJKoZIhvcNAQEBBQADggGPADCCAYoCggGBALAsqcGy
m4kPSnHmR5XfqIGQF5X+laF09851Qq6HCxNQ6EhpEjDaRfrzjl0/LnfHTgVnCwp7
YcGOl7EEReyffFK+WM9WwMlJCqtMbuPwHj0kqz50UOs1cON4A1OuvBsipJBH3r2s
w591EA/4R8N+oRbmEFsZoBW2rnRqMzjGjxdLjUA0bsCN86PekOgbXgxQIcrq8Mhl
obnG+SHjng8TotzfVNgQCG+F/JN8vkZosyBAXfxz8GtqJV07kB9NhcJOfj2numjS
DZofL3xXo5JYjFxZl43CZbk2F39uFqGRxooDil0CkfLcz+AC8dZ9gQ6U8TauMKDJ
KDBADhQkuV8k+0WxiUOpiCzXgTDPBAUctnlsCDhsX0392Na/jr1uA9LnA/QYYmII
NeVrSKvcIBWYKqTEagIWHoFDc4/pd1iHpDFlJ9yLR+xz20Anq2I7vmDaoxqBctRf
QKQ2QWiJM/4ZiN2W8lBJ3TJl4TGH/CmgCvcQFkCmHluBBMlekt5vGIlK+wIDAQAB
o0IwQDAdBgNVHQ4EFgQU4grTk1AgsZVmi9EFDSZYx9RuciMwEgYDVR0TAQH/BAgw
BgEB/wIBADALBgNVHQ8EBAMCAQYwDQYJKoZIhvcNAQEMBQADggGBAAxtlDVtALeY
0bPXmByxiOuTA+CPdhbfmC3F64LUXBb7pF+zg6JmEiF8X0z9z0FcTf7rC1DhZp84
db4lR+KeQE3WTDuQfzuhd12Y/zzmmZ/worppXMzM/ePS91ngqYg+GWt+xOpS4PPX
n/jKDA1IWYd0Fcawq8+bAi37kkHdQrCyszSoccf4alydjtQ5p8PGx9E294DjTfbd
2DAMo/9anp218/EWY1SICA3BCcofTK4cJIgpYIHiprIoFUylIZQSQYUNzceS6yqq
lw+qK+6iiVQFqESjOQHaf9v9rotlOf9mMexXHeIWdDozSvqbF2J18JY6C6HxsdYk
jT/C00KxQmoXd6bbi5nX7M//bqIYgXZbzbvysOeXiCHqq8I5ZqTjEGOCs3sbBzvh
eLT4k+Sm6to4V9gLm8TXt33TboOZdcpqzxo9NFoVBIQGg/GeOWPqI1iPtrB/Mro6
6c9U4QrMK9HPejQuxxdySFWASSs0x/o/3zytOA0jFOqRHc9jj4SAUw==
-----END CERTIFICATE-----
`;

    globalForDatabase.clickAtlasDatabase = createPool({
      host: requiredEnvironment('DB_HOST'),
      port: Number(process.env.DB_PORT || 3306),
      user: requiredEnvironment('DB_USER'),
      password: requiredEnvironment('DB_PASSWORD'),
      database: requiredEnvironment('DB_NAME'),
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 8,
      queueLimit: 0,
      enableKeepAlive: true,
      ssl: process.env.DB_SSL === 'true' ? { ca: AIVEN_CA_PEM } : undefined,
    });
  }
  return globalForDatabase.clickAtlasDatabase;
}

export async function ensureDatabaseSchema() {
  if (!globalForDatabase.clickAtlasSchema) {
    globalForDatabase.clickAtlasSchema = (async () => {
      const pool = database();
      for (const statement of schemaStatements) await pool.query(statement);
      for (const [column, type] of [
        ['archive_reason', 'VARCHAR(80) NULL'],
        ['archive_detail', 'TEXT NULL'],
        ['archived_at', 'VARCHAR(30) NULL'],
        ['reactivated_at', 'VARCHAR(30) NULL'],
        ['verification_at', 'VARCHAR(30) NULL'],
        ['messenger_blocked_at', 'VARCHAR(30) NULL'],
        ['zero_views_at', 'VARCHAR(30) NULL'],
      ]) {
        const [columns] = await pool.query<RowDataPacket[]>(
          'SHOW COLUMNS FROM profiles LIKE ?',
          [column],
        );
        if (!columns.length) {
          try {
            await pool.query(
              `ALTER TABLE profiles ADD COLUMN ${column} ${type}`,
            );
          } catch (error) {
            if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error;
          }
          if (column === 'reactivated_at') {
            await pool.query("UPDATE profiles SET reactivated_at = updated_at WHERE active = 1 AND archived_at IS NOT NULL AND updated_at > archived_at AND reactivated_at IS NULL");
          }
        }
      }
      const [destinationColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'destination_type'",
      );
      if (!destinationColumns.length) {
        await pool.query(
          "ALTER TABLE profiles ADD COLUMN destination_type VARCHAR(20) NOT NULL DEFAULT 'vsl' AFTER bridge_url",
        );
      }
      const [flowColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'flow_type'",
      );
      if (!flowColumns.length) {
        await pool.query(
          "ALTER TABLE profiles ADD COLUMN flow_type VARCHAR(20) NOT NULL DEFAULT 'bridge' AFTER subid",
        );
        await pool.query(
          "UPDATE profiles SET flow_type = CASE WHEN destination_type = 'vsl' THEN 'vturb' ELSE 'bridge' END",
        );
      }
      const [facebookProfileColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'facebook_profile'",
      );
      if (!facebookProfileColumns.length) {
        await pool.query(
          "ALTER TABLE profiles ADD COLUMN facebook_profile VARCHAR(160) NOT NULL DEFAULT 'Sem grupo' AFTER name",
        );
      }
      const [nicheColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'niche'",
      );
      if (!nicheColumns.length) {
        await pool.query(
          "ALTER TABLE profiles ADD COLUMN niche VARCHAR(10) NOT NULL DEFAULT 'ED' AFTER name",
        );
      }
      await pool.query(
        "UPDATE profiles SET niche = 'ED' WHERE niche IS NULL OR UPPER(niche) NOT IN ('ED', 'WL')",
      );
      const [linkDomainColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'link_domain_id'",
      );
      if (!linkDomainColumns.length) {
        await pool.query(
          'ALTER TABLE profiles ADD COLUMN link_domain_id VARCHAR(36) NULL AFTER facebook_profile',
        );
      }
      const [tagsColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'tags_json'",
      );
      if (!tagsColumns.length) {
        await pool.query(
          'ALTER TABLE profiles ADD COLUMN tags_json LONGTEXT NULL AFTER offer_name',
        );
      }
      const [geoRedirectColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'geo_redirect_enabled'",
      );
      if (!geoRedirectColumns.length) {
        await pool.query(
          'ALTER TABLE profiles ADD COLUMN geo_redirect_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER affiliate_url',
        );
      }
      const [producerLinksColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'producer_links_json'",
      );
      if (!producerLinksColumns.length) {
        await pool.query(
          'ALTER TABLE profiles ADD COLUMN producer_links_json LONGTEXT NULL AFTER affiliate_url',
        );
      }
      const [worldwideUrlColumns] = await pool.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM profiles LIKE 'worldwide_url'",
      );
      if (!worldwideUrlColumns.length) {
        await pool.query(
          'ALTER TABLE profiles ADD COLUMN worldwide_url TEXT NULL AFTER geo_redirect_enabled',
        );
      }
      const orderColumnMigrations = [
        [
          'country',
          "ALTER TABLE orders ADD COLUMN country VARCHAR(8) NOT NULL DEFAULT 'XX' AFTER product_code",
        ],
        [
          'currency',
          "ALTER TABLE orders ADD COLUMN currency VARCHAR(8) NOT NULL DEFAULT 'USD' AFTER country",
        ],
        [
          'order_status',
          "ALTER TABLE orders ADD COLUMN order_status VARCHAR(80) NOT NULL DEFAULT 'approved' AFTER currency",
        ],
        [
          'source_platform',
          "ALTER TABLE orders ADD COLUMN source_platform VARCHAR(40) NOT NULL DEFAULT 'platform' AFTER order_status",
        ],
        [
          'metadata',
          'ALTER TABLE orders ADD COLUMN metadata LONGTEXT NULL AFTER source_platform',
        ],
      ] as const;
      for (const [column, statement] of orderColumnMigrations) {
        const [columns] = await pool.query<RowDataPacket[]>(
          `SHOW COLUMNS FROM orders LIKE '${column}'`,
        );
        if (!columns.length) await pool.query(statement);
      }
      await pool.query(
        "UPDATE profiles SET offer_name = 'Oferta' WHERE offer_name = 'BuyGoods'",
      );
      const catalogCreatedAt = new Date().toISOString();
      await pool.execute(
        `INSERT IGNORE INTO saved_products (id, name, affiliate_url, created_at, updated_at)
         SELECT UUID(), offer_name, affiliate_url, ?, ? FROM profiles
         WHERE id <> ? AND offer_name <> '' AND affiliate_url <> ''`,
        [catalogCreatedAt, catalogCreatedAt, UNATTRIBUTED_PROFILE_ID],
      );
      await pool.query(
        `DELETE duplicate_order FROM orders AS duplicate_order
         INNER JOIN orders AS original_order
           ON duplicate_order.order_id = original_order.order_id
          AND (
            duplicate_order.created_at > original_order.created_at OR
            (duplicate_order.created_at = original_order.created_at AND duplicate_order.id > original_order.id)
          )`,
      );
      await pool.query(
        "DELETE FROM orders WHERE order_id LIKE 'buygoods-test-%'",
      );
      const [oldOrderIndexes] = await pool.query<RowDataPacket[]>(
        "SHOW INDEX FROM orders WHERE Key_name = 'idx_orders_order_conversion'",
      );
      if (oldOrderIndexes.length) {
        await pool.query(
          'ALTER TABLE orders DROP INDEX idx_orders_order_conversion',
        );
      }
      const [orderIndexes] = await pool.query<RowDataPacket[]>(
        "SHOW INDEX FROM orders WHERE Key_name = 'idx_orders_order_id'",
      );
      if (!orderIndexes.length) {
        await pool.query(
          'ALTER TABLE orders ADD UNIQUE KEY idx_orders_order_id (order_id)',
        );
      }
      const now = new Date().toISOString();
      await pool.execute(
        `INSERT IGNORE INTO profiles
         (id, name, facebook_profile, subid, bridge_url, destination_type, vsl_url,
          affiliate_url, offer_name, active, created_at, updated_at)
         VALUES (?, 'Página não identificada', 'Não identificado', '__unattributed__',
          'https://clickatlas.com.br', 'producer', '',
          'https://clickatlas.com.br', 'Não identificada', 0, ?, ?)`,
        [UNATTRIBUTED_PROFILE_ID, now, now],
      );
    })();
  }
  return globalForDatabase.clickAtlasSchema;
}

async function executeResult(sql: string, values: ExecuteValues[] = []) {
  await ensureDatabaseSchema();
  const [result] = await database().execute<ResultSetHeader>(sql, values);
  return result;
}

async function selectRows<T extends RowDataPacket[]>(
  sql: string,
  values: ExecuteValues[] = [],
) {
  await ensureDatabaseSchema();
  const [rows] = await database().execute<T>(sql, values);
  return rows;
}

function rowToProfile(row: Record<string, unknown>): Profile {
  let tags: string[] = [];
  let producerLinks: ProducerLink[] = [];
  try {
    const parsed = JSON.parse(String(row.tagsJson || '[]')) as unknown;
    if (Array.isArray(parsed)) {
      tags = parsed.filter((tag): tag is string => typeof tag === 'string');
    }
  } catch {
    tags = [];
  }
  try {
    const parsed = JSON.parse(String(row.producerLinksJson || '[]')) as unknown;
    if (Array.isArray(parsed)) {
      producerLinks = parsed
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === 'object',
        )
        .map((item, index) => ({
          label: String(item.label || String.fromCharCode(65 + index)),
          productName: String(item.productName || row.offerName || 'Oferta'),
          url: String(item.url || ''),
          weight: Number(item.weight || 0),
        }))
        .filter((item) => item.url && item.weight > 0);
    }
  } catch {
    producerLinks = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    niche: String(row.niche).toUpperCase() === 'WL' ? 'WL' : 'ED',
    facebookProfile: String(row.facebookProfile || 'Sem grupo'),
    linkDomainId: String(row.linkDomainId || ''),
    subid: String(row.subid),
    flowType:
      row.flowType === 'redirect'
        ? 'redirect'
        : row.flowType === 'vturb'
          ? 'vturb'
          : row.destinationType === 'vsl'
            ? 'vturb'
            : 'bridge',
    bridgeUrl: String(row.bridgeUrl),
    destinationType: row.destinationType === 'producer' ? 'producer' : 'vsl',
    vslUrl: String(row.vslUrl),
    affiliateUrl: String(row.affiliateUrl),
    producerLinks,
    geoRedirectEnabled: Boolean(row.geoRedirectEnabled),
    worldwideUrl: String(row.worldwideUrl || ''),
    offerName: String(row.offerName),
    tags,
    active: Boolean(row.active),
    verificationAt: row.verificationAt ? String(row.verificationAt) : undefined,
    messengerBlockedAt: row.messengerBlockedAt
      ? String(row.messengerBlockedAt)
      : undefined,
    zeroViewsAt: row.zeroViewsAt ? String(row.zeroViewsAt) : undefined,
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

const profileColumns = `id, name, niche, facebook_profile AS facebookProfile,
  link_domain_id AS linkDomainId,
  subid, flow_type AS flowType, bridge_url AS bridgeUrl,
  destination_type AS destinationType, vsl_url AS vslUrl,
  affiliate_url AS affiliateUrl,
  producer_links_json AS producerLinksJson,
  geo_redirect_enabled AS geoRedirectEnabled,
  worldwide_url AS worldwideUrl,
  offer_name AS offerName, tags_json AS tagsJson, active, created_at AS createdAt,
  updated_at AS updatedAt, verification_at AS verificationAt, messenger_blocked_at AS messengerBlockedAt,
  zero_views_at AS zeroViewsAt`;

export async function listProfiles(includeInactive = true) {
  const rows = await selectRows<DbRow[]>(
    `SELECT ${profileColumns} FROM profiles
     WHERE id <> ? ${includeInactive ? '' : 'AND active = 1'}
     ORDER BY active DESC, name ASC`,
    [UNATTRIBUTED_PROFILE_ID],
  );
  return rows.map((row) => rowToProfile(row));
}

export async function getProfileBySubid(subid: string) {
  const rows = await selectRows<DbRow[]>(
    `SELECT ${profileColumns} FROM profiles WHERE subid = ? AND active = 1 LIMIT 1`,
    [subid],
  );
  return rows[0] ? rowToProfile(rows[0]) : null;
}

export async function getProfileByClickId(clickId: string) {
  if (!clickId) return null;
  const rows = await selectRows<DbRow[]>(
    `SELECT profile_id AS profileId FROM events
     WHERE click_id = ? ORDER BY created_at DESC LIMIT 1`,
    [clickId],
  );
  return rows[0] ? getProfileById(String(rows[0].profileId)) : null;
}

export async function createProfile(input: ProfileInput) {
  await assertLinkDomain(input.linkDomainId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await executeResult(
    `INSERT INTO profiles
     (id, name, niche, facebook_profile, link_domain_id, subid, flow_type, bridge_url, destination_type, vsl_url, affiliate_url, producer_links_json, geo_redirect_enabled, worldwide_url, offer_name, tags_json, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [
      id,
      input.name,
      input.niche,
      input.facebookProfile,
      input.linkDomainId || null,
      input.subid,
      input.flowType,
      input.bridgeUrl,
      input.destinationType,
      input.vslUrl,
      input.affiliateUrl,
      JSON.stringify(input.producerLinks),
      input.geoRedirectEnabled ? 1 : 0,
      input.worldwideUrl || null,
      input.offerName,
      JSON.stringify(input.tags),
      now,
      now,
    ],
  );
  await saveProducerProducts(input.producerLinks);
  return getProfileById(id);
}

export async function getProfileById(id: string) {
  const rows = await selectRows<DbRow[]>(
    `SELECT ${profileColumns} FROM profiles WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ? rowToProfile(rows[0]) : null;
}

export async function updateProfile(id: string, input: ProfileInput) {
  await assertLinkDomain(input.linkDomainId);
  await executeResult(
    `UPDATE profiles SET name = ?, niche = ?, facebook_profile = ?, link_domain_id = ?, subid = ?, flow_type = ?, bridge_url = ?, destination_type = ?,
     vsl_url = ?, affiliate_url = ?, producer_links_json = ?, geo_redirect_enabled = ?, worldwide_url = ?, offer_name = ?, tags_json = ?, updated_at = ? WHERE id = ?`,
    [
      input.name,
      input.niche,
      input.facebookProfile,
      input.linkDomainId || null,
      input.subid,
      input.flowType,
      input.bridgeUrl,
      input.destinationType,
      input.vslUrl,
      input.affiliateUrl,
      JSON.stringify(input.producerLinks),
      input.geoRedirectEnabled ? 1 : 0,
      input.worldwideUrl || null,
      input.offerName,
      JSON.stringify(input.tags),
      new Date().toISOString(),
      id,
    ],
  );
  await saveProducerProducts(input.producerLinks);
  return getProfileById(id);
}

export async function updateProducerAffiliateUrls(
  affiliateUrl: string,
  offerName: string,
) {
  const result = await executeResult(
    `UPDATE profiles SET affiliate_url = ?, offer_name = ?, producer_links_json = NULL, updated_at = ?
     WHERE destination_type = 'producer' AND id <> ?`,
    [
      affiliateUrl,
      offerName,
      new Date().toISOString(),
      UNATTRIBUTED_PROFILE_ID,
    ],
  );
  await saveProduct(offerName, affiliateUrl);
  return result.affectedRows;
}

function rowToSavedProduct(row: Record<string, unknown>): SavedProduct {
  return {
    id: String(row.id),
    name: String(row.name),
    affiliateUrl: String(row.affiliateUrl),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

const savedProductColumns = `id, name, affiliate_url AS affiliateUrl,
  created_at AS createdAt, updated_at AS updatedAt`;

export async function listSavedProducts() {
  const rows = await selectRows<DbRow[]>(
    `SELECT ${savedProductColumns} FROM saved_products ORDER BY name ASC`,
  );
  return rows.map((row) => rowToSavedProduct(row));
}

export async function saveProduct(name: string, affiliateUrl: string) {
  const normalizedName = name.trim();
  const normalizedUrl = affiliateUrl.trim();
  const now = new Date().toISOString();
  await executeResult(
    `INSERT INTO saved_products (id, name, affiliate_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE affiliate_url = VALUES(affiliate_url), updated_at = VALUES(updated_at)`,
    [crypto.randomUUID(), normalizedName, normalizedUrl, now, now],
  );
  const rows = await selectRows<DbRow[]>(
    `SELECT ${savedProductColumns} FROM saved_products WHERE name = ? LIMIT 1`,
    [normalizedName],
  );
  return rows[0] ? rowToSavedProduct(rows[0]) : null;
}

async function saveProducerProducts(products: ProducerLink[]) {
  for (const product of products) {
    if (product.productName.trim() && product.url.trim()) {
      await saveProduct(product.productName, product.url);
    }
  }
}

async function pushEndpointHash(endpoint: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(endpoint),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function upsertPushSubscription(
  subscription: StoredPushSubscription,
) {
  const now = new Date().toISOString();
  await executeResult(
    `INSERT INTO push_subscriptions
     (endpoint_hash, endpoint, p256dh, auth, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE endpoint = VALUES(endpoint),
       p256dh = VALUES(p256dh), auth = VALUES(auth), updated_at = VALUES(updated_at)`,
    [
      await pushEndpointHash(subscription.endpoint),
      subscription.endpoint,
      subscription.p256dh,
      subscription.auth,
      now,
      now,
    ],
  );
}

export async function listPushSubscriptions() {
  const rows = await selectRows<DbRow[]>(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions',
  );
  return rows.map((row): StoredPushSubscription => ({
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
  }));
}

export async function deletePushSubscription(endpoint: string) {
  const result = await executeResult(
    'DELETE FROM push_subscriptions WHERE endpoint_hash = ?',
    [await pushEndpointHash(endpoint)],
  );
  return result.affectedRows > 0;
}

export async function reserveCheckoutTest(
  testKey: string,
  source: 'daily' | 'manual',
) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const result = await executeResult(
    `INSERT IGNORE INTO checkout_tests
     (id, test_key, source, status, telegram_sent, push_sent, created_at, updated_at)
     VALUES (?, ?, ?, 'running', 0, 0, ?, ?)`,
    [id, testKey, source, now, now],
  );
  return result.affectedRows > 0 ? id : null;
}

export async function finishCheckoutTest(
  id: string,
  telegramSent: boolean,
  pushSent: boolean,
) {
  await executeResult(
    `UPDATE checkout_tests
     SET status = ?, telegram_sent = ?, push_sent = ?, updated_at = ?
     WHERE id = ?`,
    [
      telegramSent || pushSent ? 'sent' : 'failed',
      telegramSent ? 1 : 0,
      pushSent ? 1 : 0,
      new Date().toISOString(),
      id,
    ],
  );
}

export async function listCheckoutTests(limit = 30) {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  const rows = await selectRows<DbRow[]>(
    `SELECT id, source, status, telegram_sent AS telegramSent,
     push_sent AS pushSent, created_at AS createdAt
     FROM checkout_tests ORDER BY created_at DESC LIMIT ${safeLimit}`,
  );
  return rows.map((row): CheckoutTestRecord => ({
    id: String(row.id),
    source: row.source === 'daily' ? 'daily' : 'manual',
    status:
      row.status === 'sent'
        ? 'sent'
        : row.status === 'failed'
          ? 'failed'
          : 'running',
    telegramSent: Boolean(row.telegramSent),
    pushSent: Boolean(row.pushSent),
    createdAt: String(row.createdAt),
  }));
}

export async function countryForClick(profileId: string, clickId: string) {
  const rows = await selectRows<DbRow[]>(
    `SELECT country FROM events
     WHERE profile_id = ? AND click_id = ? AND country <> 'XX'
     ORDER BY (event_type = 'checkout') DESC, created_at DESC LIMIT 1`,
    [profileId, clickId],
  );
  return rows[0] ? String(rows[0].country) : 'XX';
}

function rowToLinkDomain(row: Record<string, unknown>): LinkDomain {
  return {
    id: String(row.id),
    hostname: String(row.hostname),
    active: Boolean(row.active),
    createdAt: String(row.createdAt),
  };
}

export async function listLinkDomains() {
  const rows = await selectRows<DbRow[]>(
    `SELECT id, hostname, active, created_at AS createdAt
     FROM link_domains WHERE active = 1 ORDER BY hostname ASC`,
  );
  return rows.map((row) => rowToLinkDomain(row));
}

export async function getLinkDomainById(id: string) {
  const rows = await selectRows<DbRow[]>(
    `SELECT id, hostname, active, created_at AS createdAt
     FROM link_domains WHERE id = ? AND active = 1 LIMIT 1`,
    [id],
  );
  return rows[0] ? rowToLinkDomain(rows[0]) : null;
}

async function assertLinkDomain(id: string) {
  if (!id) return;
  if (!(await getLinkDomainById(id))) {
    throw new Error(
      'O domínio público selecionado não existe ou está desativado.',
    );
  }
}

export async function createLinkDomain(hostname: string) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await executeResult(
    `INSERT INTO link_domains (id, hostname, active, created_at)
     VALUES (?, ?, 1, ?)`,
    [id, hostname, createdAt],
  );
  return getLinkDomainById(id);
}

export async function deleteLinkDomain(id: string) {
  const rows = await selectRows<DbRow[]>(
    'SELECT COUNT(*) AS total FROM profiles WHERE link_domain_id = ?',
    [id],
  );
  if (Number(rows[0]?.total || 0) > 0) {
    throw new Error('Este domínio está sendo usado por uma ou mais páginas.');
  }
  const result = await executeResult('DELETE FROM link_domains WHERE id = ?', [
    id,
  ]);
  return result.affectedRows > 0;
}

export async function listArchivedPages() {
  const rows = await selectRows<DbRow[]>(
    `SELECT id, name, facebook_profile AS owner, archive_reason AS reason,
      archive_detail AS detail, archived_at AS archivedAt
      FROM profiles WHERE active = 0 AND id <> ? ORDER BY archived_at DESC, name`,
    [UNATTRIBUTED_PROFILE_ID],
  );
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    owner: String(row.owner),
    reason: row.reason ? String(row.reason) : '',
    detail: row.detail ? String(row.detail) : '',
    archivedAt: row.archivedAt ? String(row.archivedAt) : '',
  }));
}

export async function updateArchiveReason(id: string, archive: ArchiveReason) {
  const result = await executeResult(
    'UPDATE profiles SET archive_reason = ?, archive_detail = ? WHERE id = ? AND active = 0',
    [archive.reason, archive.detail, id],
  );
  return result.affectedRows > 0;
}

const profileQueueColumns = {
  verification: 'verification_at',
  messenger: 'messenger_blocked_at',
  'zero-views': 'zero_views_at',
} as const;

export async function setProfileQueue(
  id: string,
  queue: keyof typeof profileQueueColumns,
  pending: boolean,
) {
  const column = profileQueueColumns[queue];
  const assignment = pending
    ? Object.values(profileQueueColumns)
        .map((field) =>
          field === column
            ? `${field} = COALESCE(${field}, ?)`
            : `${field} = NULL`,
        )
        .join(', ')
    : `${column} = NULL`;
  await executeResult(
    `UPDATE profiles SET ${assignment} WHERE id = ? AND active = 1 AND id <> ?`,
    pending
      ? [new Date().toISOString(), id, UNATTRIBUTED_PROFILE_ID]
      : [id, UNATTRIBUTED_PROFILE_ID],
  );
  const profile = await getProfileById(id);
  return profile?.active && id !== UNATTRIBUTED_PROFILE_ID ? profile : null;
}

export async function setProfileActive(
  id: string,
  active: boolean,
  archive?: ArchiveReason,
) {
  if (!active) {
    const now = new Date().toISOString();
    await executeResult(
      'UPDATE profiles SET active = 0, verification_at = NULL, messenger_blocked_at = NULL, zero_views_at = NULL, updated_at = ?, archived_at = ?, archive_reason = ?, archive_detail = ? WHERE id = ? AND active = 1',
      [now, now, archive?.reason ?? null, archive?.detail ?? null, id],
    );
    return getProfileById(id);
  }
  await executeResult(
    'UPDATE profiles SET reactivated_at = IF(active = 0, ?, reactivated_at), active = 1, updated_at = ? WHERE id = ?',
    [new Date().toISOString(), new Date().toISOString(), id],
  );
  return getProfileById(id);
}

export async function recordEvent(input: {
  profileId: string;
  clickId: string;
  eventType: FunnelEventType;
  country?: string;
  isBot?: boolean;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
  createdAt?: string;
}) {
  const dedupeKey =
    input.dedupeKey ?? `${input.eventType}:${input.profileId}:${input.clickId}`;
  const result = await executeResult(
    `INSERT IGNORE INTO events
     (id, profile_id, click_id, event_type, country, is_bot, dedupe_key, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.profileId,
      input.clickId,
      input.eventType,
      input.country ?? 'XX',
      input.isBot ? 1 : 0,
      dedupeKey,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.createdAt ?? new Date().toISOString(),
    ],
  );
  if (result.affectedRows === 0 && input.country && input.country !== 'XX') {
    await executeResult(
      "UPDATE events SET country = ? WHERE dedupe_key = ? AND country = 'XX'",
      [input.country, dedupeKey],
    );
  }
  return result.affectedRows > 0;
}

export async function recordAccessVisit(input: {
  visitId: string;
  profileId: string;
  visitorId: string;
  clickId: string;
  country?: string;
  connectionType?: AccessConnectionType;
  createdAt?: string;
}) {
  const result = await executeResult(
    `INSERT IGNORE INTO access_visits
     (id, profile_id, visitor_id, click_id, country, connection_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.visitId,
      input.profileId,
      input.visitorId,
      input.clickId,
      input.country ?? 'XX',
      input.connectionType ?? 'unknown',
      input.createdAt ?? new Date().toISOString(),
    ],
  );
  return result.affectedRows > 0;
}

export async function getCachedIpIntelligence(ipHash: string) {
  const rows = await selectRows<DbRow[]>(
    `SELECT country, connection_type AS connectionType,
     checked_at AS checkedAt
     FROM ip_intelligence_cache WHERE ip_hash = ? LIMIT 1`,
    [ipHash],
  );
  if (!rows[0]) return null;
  return {
    country: String(rows[0].country || 'XX'),
    connectionType: String(
      rows[0].connectionType || 'unknown',
    ) as AccessConnectionType,
    checkedAt: String(rows[0].checkedAt),
  };
}

export async function cacheIpIntelligence(input: {
  ipHash: string;
  country: string;
  connectionType: AccessConnectionType;
}) {
  await executeResult(
    `INSERT INTO ip_intelligence_cache
     (ip_hash, country, connection_type, checked_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE country = VALUES(country),
       connection_type = VALUES(connection_type),
       checked_at = VALUES(checked_at)`,
    [
      input.ipHash,
      input.country,
      input.connectionType,
      new Date().toISOString(),
    ],
  );
}

export async function recordSale(input: {
  orderId: string;
  profileId: string;
  clickId?: string | null;
  productCode?: string | null;
  country?: string;
  currency?: string;
  orderStatus?: string;
  source?: string;
  metadata?: Record<string, unknown>;
  commissionAmount: number;
  conversionType: string;
  isUpsell: boolean;
  parentOrder?: string | null;
  createdAt?: string;
}) {
  const result = await executeResult(
    `INSERT IGNORE INTO orders
     (id, order_id, profile_id, click_id, product_code, country, currency,
      order_status, source_platform, metadata, commission_amount,
      conversion_type, is_upsell, parent_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.orderId,
      input.profileId,
      input.clickId ?? null,
      input.productCode ?? null,
      input.country ?? 'XX',
      input.currency ?? 'USD',
      input.orderStatus ?? 'approved',
      input.source ?? 'platform',
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.commissionAmount,
      input.conversionType,
      input.isUpsell ? 1 : 0,
      input.parentOrder ?? null,
      input.createdAt ?? new Date().toISOString(),
    ],
  );
  return result.affectedRows > 0;
}

export async function deleteSale(id: string) {
  const result = await executeResult('DELETE FROM orders WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

export async function updateSale(
  id: string,
  input: {
    orderId: string;
    profileId: string;
    commissionAmount: number;
    createdAt: string;
  },
) {
  const result = await executeResult(
    `UPDATE orders
     SET order_id = ?, profile_id = ?, commission_amount = ?, created_at = ?
     WHERE id = ?`,
    [
      input.orderId,
      input.profileId,
      input.commissionAmount,
      input.createdAt,
      id,
    ],
  );
  return result.affectedRows > 0;
}

export async function logTelegramDelivery(input: {
  eventKind: 'checkout' | 'sale';
  referenceId: string;
  status: 'sent' | 'failed' | 'disabled';
  error?: string;
}) {
  await executeResult(
    `INSERT INTO telegram_deliveries
     (id, event_kind, reference_id, status, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.eventKind,
      input.referenceId,
      input.status,
      input.error?.slice(0, 600) ?? null,
      new Date().toISOString(),
    ],
  );
}

function rowToSaleRecord(row: Record<string, unknown>): SaleRecord {
  const unattributed = String(row.profileId) === UNATTRIBUTED_PROFILE_ID;
  return {
    id: String(row.id),
    orderId: String(row.orderId),
    profileId: String(row.profileId),
    profileName: unattributed
      ? 'Página não identificada'
      : String(row.profileName),
    facebookProfile: unattributed
      ? 'Não identificado'
      : String(row.facebookProfile),
    profileSubid: unattributed ? '' : String(row.profileSubid),
    clickId: String(row.clickId || ''),
    productName: String(row.productName || ''),
    country: String(row.country || 'XX'),
    currency: String(row.currency || 'USD'),
    orderStatus: String(row.orderStatus || 'approved'),
    source: String(row.source || 'platform'),
    commission: Number(row.commission),
    conversionType: String(row.conversionType),
    createdAt: String(row.createdAt),
  };
}

export async function getActivityData(
  period: PeriodKey,
  customPeriod: CustomPeriod = {},
): Promise<ActivityData> {
  const { start, end } = periodRange(period, customPeriod);
  const eventConditions = ["e.event_type = 'checkout'"];
  const eventValues: ExecuteValues[] = [];
  const orderConditions = ['1 = 1'];
  const orderValues: ExecuteValues[] = [];
  if (start) {
    eventConditions.push('e.created_at >= ?');
    eventValues.push(start);
    orderConditions.push('o.created_at >= ?');
    orderValues.push(start);
  }
  if (end) {
    eventConditions.push('e.created_at < ?');
    eventValues.push(end);
    orderConditions.push('o.created_at < ?');
    orderValues.push(end);
  }

  const [checkoutRows, saleRows] = await Promise.all([
    selectRows<DbRow[]>(
      `SELECT e.id, e.profile_id AS profileId, p.name AS profileName,
       p.facebook_profile AS facebookProfile, p.subid AS profileSubid,
       e.click_id AS clickId, e.country, e.created_at AS createdAt,
       CASE WHEN JSON_VALID(e.metadata) THEN
         COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.productName')), 'null'), '')
       ELSE '' END AS productName,
       CASE WHEN JSON_VALID(e.metadata) THEN
         COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.productCode')), 'null'), '')
       ELSE '' END AS productCode,
       CASE WHEN JSON_VALID(e.metadata) THEN
         COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.source')), 'null'), 'platform')
       ELSE 'platform' END AS source
       FROM events e INNER JOIN profiles p ON p.id = e.profile_id
       WHERE ${eventConditions.join(' AND ')}
       ORDER BY e.created_at DESC`,
      eventValues,
    ),
    selectRows<DbRow[]>(
      `SELECT o.id, o.order_id AS orderId, o.profile_id AS profileId,
       p.name AS profileName, p.facebook_profile AS facebookProfile,
       p.subid AS profileSubid, o.click_id AS clickId,
       o.product_code AS productName, o.country, o.currency,
       o.order_status AS orderStatus, o.source_platform AS source,
       o.commission_amount AS commission,
       o.conversion_type AS conversionType, o.created_at AS createdAt
       FROM orders o INNER JOIN profiles p ON p.id = o.profile_id
       WHERE ${orderConditions.join(' AND ')}
       ORDER BY o.created_at DESC`,
      orderValues,
    ),
  ]);

  return {
    checkouts: checkoutRows.map((row): CheckoutRecord => {
      const unattributed = String(row.profileId) === UNATTRIBUTED_PROFILE_ID;
      return {
        id: String(row.id),
        profileId: String(row.profileId),
        profileName: unattributed
          ? 'Página não identificada'
          : String(row.profileName),
        facebookProfile: unattributed
          ? 'Não identificado'
          : String(row.facebookProfile),
        profileSubid: unattributed ? '' : String(row.profileSubid),
        clickId: String(row.clickId),
        country: String(row.country || 'XX'),
        productName: String(row.productName || ''),
        productCode: String(row.productCode || ''),
        source: String(row.source || 'platform'),
        createdAt: String(row.createdAt),
      };
    }),
    sales: saleRows.map((row) => rowToSaleRecord(row)),
  };
}

function percentage(numerator: number, denominator: number) {
  return denominator ? Math.round((numerator / denominator) * 10_000) / 100 : 0;
}

function brazilMonthRange() {
  const brazilNow = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const year = brazilNow.getUTCFullYear();
  const month = brazilNow.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, month, 1, 3)).toISOString();
  const end = new Date(Date.UTC(year, month + 1, 1, 3)).toISOString();
  return { year, month, daysInMonth, start, end };
}

function trafficBuckets(
  period: PeriodKey,
  start: string | null,
  end: string | null,
) {
  const brazilOffset = 3 * 60 * 60 * 1000;
  const localDateKey = (value: Date) =>
    new Date(value.getTime() - brazilOffset).toISOString().slice(0, 10);

  if (period === 'today' || period === 'yesterday') {
    const date = localDateKey(start ? new Date(start) : new Date());
    return Array.from({ length: 24 }, (_, hour) => ({
      key: `${date} ${String(hour).padStart(2, '0')}`,
      label: `${String(hour).padStart(2, '0')}h`,
      visitors: 0,
      vsl: 0,
    }));
  }

  const firstDate = localDateKey(
    start ? new Date(start) : new Date(Date.now() - 29 * 86_400_000),
  );
  const lastDate = localDateKey(
    end ? new Date(new Date(end).getTime() - 1) : new Date(),
  );
  const first = new Date(`${firstDate}T00:00:00.000Z`);
  const last = new Date(`${lastDate}T00:00:00.000Z`);
  const buckets: Array<{
    key: string;
    label: string;
    visitors: number;
    vsl: number;
  }> = [];

  for (
    let cursor = first;
    cursor <= last;
    cursor = new Date(cursor.getTime() + 86_400_000)
  ) {
    const key = cursor.toISOString().slice(0, 10);
    buckets.push({
      key,
      label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
      visitors: 0,
      vsl: 0,
    });
  }

  return buckets;
}

export async function getDashboardData(
  period: PeriodKey,
  includeBots: boolean,
  customPeriod: CustomPeriod = {},
): Promise<DashboardData> {
  const profiles = await listProfiles(true);
  const reportProfileIds = [
    ...profiles.map((profile) => profile.id),
    UNATTRIBUTED_PROFILE_ID,
  ];
  const { start, end } = periodRange(period, customPeriod);
  const dayInMilliseconds = 86_400_000;
  const comparisonShift =
    period === 'today' || period === 'yesterday'
      ? dayInMilliseconds
      : period === '7d'
        ? 7 * dayInMilliseconds
        : period === '30d'
          ? 30 * dayInMilliseconds
          : period === 'custom' && start && end
            ? new Date(end).getTime() - new Date(start).getTime()
            : null;
  const comparisonStart =
    start && comparisonShift
      ? new Date(new Date(start).getTime() - comparisonShift).toISOString()
      : null;
  const comparisonEnd =
    start && comparisonShift
      ? new Date(
          (end ? new Date(end) : new Date()).getTime() - comparisonShift,
        ).toISOString()
      : null;
  const monthRange = brazilMonthRange();
  const conditions = ['1 = 1'];
  const values: ExecuteValues[] = [];
  conditions.push(
    `profile_id IN (${reportProfileIds.map(() => '?').join(', ')})`,
  );
  values.push(...reportProfileIds);
  if (!includeBots) conditions.push('is_bot = 0');
  if (start) {
    conditions.push('created_at >= ?');
    values.push(start);
  }
  if (end) {
    conditions.push('created_at < ?');
    values.push(end);
  }
  const eventWhere = conditions.join(' AND ');
  const hourlyTraffic = period === 'today' || period === 'yesterday';
  const trafficFormat = hourlyTraffic ? '%Y-%m-%d %H' : '%Y-%m-%d';

  const accessConditions = [
    `profileId IN (${reportProfileIds.map(() => '?').join(', ')})`,
  ];
  const accessValues: ExecuteValues[] = [...reportProfileIds];
  if (start) {
    accessConditions.push('createdAt >= ?');
    accessValues.push(start);
  }
  if (end) {
    accessConditions.push('createdAt < ?');
    accessValues.push(end);
  }

  const orderConditions = ['1 = 1'];
  const orderValues: ExecuteValues[] = [];
  orderConditions.push(
    `profile_id IN (${reportProfileIds.map(() => '?').join(', ')})`,
  );
  orderValues.push(...reportProfileIds);
  if (start) {
    orderConditions.push('created_at >= ?');
    orderValues.push(start);
  }
  if (end) {
    orderConditions.push('created_at < ?');
    orderValues.push(end);
  }

  const previousEventConditions = [
    `profile_id IN (${reportProfileIds.map(() => '?').join(', ')})`,
  ];
  const previousEventValues: ExecuteValues[] = [...reportProfileIds];
  if (!includeBots) previousEventConditions.push('is_bot = 0');
  if (comparisonStart && comparisonEnd) {
    previousEventConditions.push('created_at >= ?', 'created_at < ?');
    previousEventValues.push(comparisonStart, comparisonEnd);
  }

  const previousOrderConditions = [
    `profile_id IN (${reportProfileIds.map(() => '?').join(', ')})`,
  ];
  const previousOrderValues: ExecuteValues[] = [...reportProfileIds];
  if (comparisonStart && comparisonEnd) {
    previousOrderConditions.push('created_at >= ?', 'created_at < ?');
    previousOrderValues.push(comparisonStart, comparisonEnd);
  }

  const [
    eventCounts,
    orderCounts,
    countries,
    accessVisitRows,
    journeyRows,
    accessOrderRows,
    monthlyOrderRows,
    monthlyProfileOrderRows,
    recentSaleRows,
    trafficRows,
    previousEventRows,
    previousOrderRows,
  ] = await Promise.all([
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, event_type AS eventType,
       COUNT(DISTINCT click_id) AS amount
       FROM events WHERE ${eventWhere}
       GROUP BY profile_id, event_type`,
      values,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, COUNT(*) AS sales,
       COALESCE(SUM(commission_amount), 0) AS commission
       FROM orders WHERE ${orderConditions.join(' AND ')}
       GROUP BY profile_id`,
      orderValues,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, country,
       COUNT(DISTINCT click_id) AS visitors
       FROM events WHERE event_type = 'bridge_view' AND ${eventWhere}
       GROUP BY profile_id, country ORDER BY visitors DESC`,
      values,
    ),
    selectRows<DbRow[]>(
      `SELECT * FROM (
         SELECT av.id AS visitId, av.profile_id AS profileId,
           av.visitor_id AS visitorId, av.click_id AS clickId,
           av.country, av.connection_type AS connectionType,
           av.created_at AS createdAt
         FROM access_visits av
         UNION ALL
         SELECT e.id AS visitId, e.profile_id AS profileId,
           e.click_id AS visitorId, e.click_id AS clickId,
           e.country,
           CASE WHEN e.is_bot = 1 THEN 'bot' ELSE 'unknown' END AS connectionType,
           e.created_at AS createdAt
         FROM events e
         WHERE e.event_type = 'bridge_view'
           AND NOT EXISTS (
             SELECT 1 FROM access_visits av
             WHERE av.profile_id = e.profile_id AND av.click_id = e.click_id
           )
       ) access_history
       WHERE ${accessConditions.join(' AND ')}
       ORDER BY createdAt DESC LIMIT 10000`,
      accessValues,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, click_id AS clickId,
       MIN(created_at) AS firstSeenAt,
       SUBSTRING_INDEX(
         GROUP_CONCAT(country ORDER BY (country = 'XX') ASC, created_at ASC SEPARATOR ','), ',', 1
       ) AS country,
       MAX(event_type = 'bridge_view') AS bridgeView,
       MAX(event_type = 'bridge_to_vsl') AS bridgeToVsl,
       MAX(event_type = 'vsl_view') AS vslView,
       MAX(event_type = 'vsl_to_checkout') AS vslToCheckout,
       MAX(event_type = 'checkout') AS checkout,
       MAX(CASE WHEN event_type IN ('bridge_to_vsl', 'vsl_to_checkout')
         AND JSON_VALID(metadata)
         THEN JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.variant')) END) AS producerVariant,
       MAX(CASE WHEN event_type IN ('bridge_to_vsl', 'vsl_to_checkout')
         AND JSON_VALID(metadata)
         THEN JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.productName')) END) AS producerProduct
       FROM events WHERE ${eventWhere}
       GROUP BY profile_id, click_id
       ORDER BY firstSeenAt DESC LIMIT 10000`,
      values,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, click_id AS clickId,
       COUNT(*) AS sales, COALESCE(SUM(commission_amount), 0) AS commission
       FROM orders
       WHERE click_id IS NOT NULL AND click_id <> ''
       AND ${orderConditions.join(' AND ')}
       GROUP BY profile_id, click_id`,
      orderValues,
    ),
    selectRows<DbRow[]>(
      `SELECT DATE_FORMAT(
           DATE_SUB(
             STR_TO_DATE(SUBSTRING(created_at, 1, 19), '%Y-%m-%dT%H:%i:%s'),
             INTERVAL 3 HOUR
           ),
           '%Y-%m-%d'
         ) AS saleDate, COUNT(*) AS sales,
         COALESCE(SUM(commission_amount), 0) AS commission
         FROM orders WHERE created_at >= ? AND created_at < ?
         AND profile_id IN (${reportProfileIds.map(() => '?').join(', ')})
         GROUP BY saleDate ORDER BY saleDate ASC`,
      [monthRange.start, monthRange.end, ...reportProfileIds],
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, COUNT(*) AS sales,
       COALESCE(SUM(commission_amount), 0) AS commission
       FROM orders WHERE created_at >= ? AND created_at < ?
       AND profile_id IN (${reportProfileIds.map(() => '?').join(', ')})
       GROUP BY profile_id`,
      [monthRange.start, monthRange.end, ...reportProfileIds],
    ),
    selectRows<DbRow[]>(
      `SELECT o.id, o.order_id AS orderId, o.profile_id AS profileId,
       p.name AS profileName,
       p.facebook_profile AS facebookProfile, p.subid AS profileSubid,
       o.click_id AS clickId, o.product_code AS productName,
       o.country, o.currency, o.order_status AS orderStatus,
       o.source_platform AS source,
       o.commission_amount AS commission,
       o.conversion_type AS conversionType, o.created_at AS createdAt
       FROM orders o INNER JOIN profiles p ON p.id = o.profile_id
       ORDER BY o.created_at DESC LIMIT 100`,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, DATE_FORMAT(
         DATE_SUB(
           STR_TO_DATE(SUBSTRING(created_at, 1, 19), '%Y-%m-%dT%H:%i:%s'),
           INTERVAL 3 HOUR
         ),
         '${trafficFormat}'
       ) AS bucket, event_type AS eventType,
       COUNT(DISTINCT click_id) AS amount
       FROM events
       WHERE event_type IN ('bridge_view', 'bridge_to_vsl')
       AND ${eventWhere}
       GROUP BY profile_id, bucket, event_type
       ORDER BY bucket ASC`,
      values,
    ),
    comparisonStart && comparisonEnd
      ? selectRows<DbRow[]>(
          `SELECT event_type AS eventType,
           COUNT(DISTINCT click_id) AS amount
           FROM events WHERE ${previousEventConditions.join(' AND ')}
           GROUP BY event_type`,
          previousEventValues,
        )
      : Promise.resolve([]),
    comparisonStart && comparisonEnd
      ? selectRows<DbRow[]>(
          `SELECT COUNT(*) AS sales,
           COALESCE(SUM(commission_amount), 0) AS commission
           FROM orders WHERE ${previousOrderConditions.join(' AND ')}`,
          previousOrderValues,
        )
      : Promise.resolve([]),
  ]);

  const trafficSeries = trafficBuckets(period, start, end);
  const trafficByKey = new Map(
    trafficSeries.map((point) => [point.key, point]),
  );
  const profileTrafficSeries = new Map(
    profiles.map((profile) => [profile.id, trafficBuckets(period, start, end)]),
  );
  const profileTrafficByKey = new Map(
    Array.from(profileTrafficSeries, ([profileId, points]) => [
      profileId,
      new Map(points.map((point) => [point.key, point])),
    ]),
  );
  for (const row of trafficRows) {
    const point = trafficByKey.get(String(row.bucket));
    if (!point) continue;
    const profilePoint = profileTrafficByKey
      .get(String(row.profileId))
      ?.get(String(row.bucket));
    if (String(row.eventType) === 'bridge_view') {
      point.visitors += Number(row.amount);
      if (profilePoint) profilePoint.visitors = Number(row.amount);
    } else if (String(row.eventType) === 'bridge_to_vsl') {
      point.vsl += Number(row.amount);
      if (profilePoint) profilePoint.vsl = Number(row.amount);
    }
  }

  const recentSales: SaleRecord[] = recentSaleRows.map((row) =>
    rowToSaleRecord(row),
  );

  const monthlyOrderMap = new Map<
    string,
    { sales: number; commission: number }
  >();
  for (const row of monthlyOrderRows) {
    monthlyOrderMap.set(String(row.saleDate), {
      sales: Number(row.sales),
      commission: Number(row.commission),
    });
  }
  const monthlySales = Array.from(
    { length: monthRange.daysInMonth },
    (_, index) => {
      const day = index + 1;
      const date = `${monthRange.year}-${String(monthRange.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const totals = monthlyOrderMap.get(date) ?? { sales: 0, commission: 0 };
      return { date, day, ...totals };
    },
  );

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const monthlySellers = monthlyProfileOrderRows
    .filter((row) => {
      const profileId = String(row.profileId);
      return (
        profileId === UNATTRIBUTED_PROFILE_ID ||
        Boolean(profileById.get(profileId)?.active)
      );
    })
    .map((row) => {
      const profileId = String(row.profileId);
      const profile = profileById.get(profileId);
      return {
        id: profileId,
        name:
          profileId === UNATTRIBUTED_PROFILE_ID
            ? 'Página não identificada'
            : (profile?.name ?? 'Página removida'),
        facebookProfile:
          profileId === UNATTRIBUTED_PROFILE_ID
            ? 'Não identificado'
            : (profile?.facebookProfile ?? 'Não identificado'),
        sales: Number(row.sales),
        commission: Number(row.commission),
      };
    })
    .sort((first, second) =>
      second.sales === first.sales
        ? second.commission - first.commission
        : second.sales - first.sales,
    );

  const eventMap = new Map<string, number>();
  for (const row of eventCounts) {
    eventMap.set(
      `${String(row.profileId)}:${String(row.eventType)}`,
      Number(row.amount),
    );
  }
  const orderMap = new Map<string, { sales: number; commission: number }>();
  let unattributedSales = 0;
  let unattributedCommission = 0;
  for (const row of orderCounts) {
    if (String(row.profileId) === UNATTRIBUTED_PROFILE_ID) {
      unattributedSales += Number(row.sales);
      unattributedCommission += Number(row.commission);
      continue;
    }
    orderMap.set(String(row.profileId), {
      sales: Number(row.sales),
      commission: Number(row.commission),
    });
  }

  const countryMap = new Map<
    string,
    Array<{ country: string; visitors: number }>
  >();
  const countryTotals = new Map<string, number>();
  const countryProfiles = new Map<
    string,
    Array<{
      id: string;
      name: string;
      facebookProfile: string;
      visitors: number;
      active: boolean;
    }>
  >();
  for (const row of countries) {
    const profileId = String(row.profileId);
    const profileCountries = countryMap.get(profileId) ?? [];
    profileCountries.push({
      country: String(row.country),
      visitors: Number(row.visitors),
    });
    countryMap.set(profileId, profileCountries);
    const country = String(row.country || 'XX');
    countryTotals.set(
      country,
      (countryTotals.get(country) ?? 0) + Number(row.visitors),
    );

    const profile = profileById.get(profileId);
    const profiles = countryProfiles.get(country) ?? [];
    profiles.push({
      id: profileId,
      name:
        profileId === UNATTRIBUTED_PROFILE_ID
          ? 'Página não identificada'
          : (profile?.name ?? 'Página removida'),
      facebookProfile:
        profileId === UNATTRIBUTED_PROFILE_ID
          ? 'Não identificado'
          : (profile?.facebookProfile ?? 'Não identificado'),
      visitors: Number(row.visitors),
      active: profileId === UNATTRIBUTED_PROFILE_ID || Boolean(profile?.active),
    });
    countryProfiles.set(country, profiles);
  }
  const topCountries = Array.from(countryTotals, ([country, visitors]) => ({
    country,
    visitors,
    profiles: (countryProfiles.get(country) ?? []).sort(
      (first, second) => second.visitors - first.visitors,
    ),
  }))
    .sort((first, second) => second.visitors - first.visitors)
    .slice(0, 20);

  const accessOrderMap = new Map<
    string,
    { sales: number; commission: number }
  >();
  for (const row of accessOrderRows) {
    accessOrderMap.set(`${String(row.profileId)}:${String(row.clickId)}`, {
      sales: Number(row.sales),
      commission: Number(row.commission),
    });
  }

  const journeyMap = new Map<string, DbRow>();
  for (const row of journeyRows) {
    journeyMap.set(`${String(row.profileId)}:${String(row.clickId)}`, row);
  }

  const connectionType = (value: unknown): AccessConnectionType => {
    const normalized = String(value || 'unknown');
    return ['normal', 'vpn_proxy', 'datacenter', 'bot'].includes(normalized)
      ? (normalized as AccessConnectionType)
      : 'unknown';
  };
  const connectionPriority: Record<AccessConnectionType, number> = {
    unknown: 0,
    normal: 1,
    datacenter: 2,
    vpn_proxy: 3,
    bot: 4,
  };
  type AccessAccumulator = ProfileAccess & { seenClickIds: Set<string> };
  const accessAccumulatorMap = new Map<
    string,
    Map<string, AccessAccumulator>
  >();
  for (const row of accessVisitRows) {
    const profileId = String(row.profileId);
    const clickId = String(row.clickId);
    const visitorId = String(row.visitorId || clickId);
    const visitId = String(row.visitId || crypto.randomUUID());
    const visitedAt = String(row.createdAt);
    const visitCountry = String(row.country || 'XX');
    const visitConnection = connectionType(row.connectionType);
    const journey = journeyMap.get(`${profileId}:${clickId}`);
    const order = accessOrderMap.get(`${profileId}:${clickId}`) ?? {
      sales: 0,
      commission: 0,
    };
    const history = {
      visitId,
      clickId,
      country: visitCountry,
      connectionType: visitConnection,
      visitedAt,
      bridgeView: journey ? Boolean(journey.bridgeView) : true,
      bridgeToVsl: Boolean(journey?.bridgeToVsl),
      checkout: Boolean(journey?.checkout),
      sales: order.sales,
    };
    const profileAccesses =
      accessAccumulatorMap.get(profileId) ??
      new Map<string, AccessAccumulator>();
    const current = profileAccesses.get(visitorId);
    if (!current) {
      profileAccesses.set(visitorId, {
        visitorId,
        clickId,
        accessCount: 1,
        country: visitCountry,
        connectionType: visitConnection,
        firstSeenAt: visitedAt,
        lastSeenAt: visitedAt,
        bridgeView: history.bridgeView,
        bridgeToVsl: history.bridgeToVsl,
        vslView: Boolean(journey?.vslView),
        vslToCheckout: Boolean(journey?.vslToCheckout),
        checkout: history.checkout,
        sales: order.sales,
        commission: order.commission,
        producerVariant: String(journey?.producerVariant || ''),
        producerProduct: String(journey?.producerProduct || ''),
        history: [history],
        seenClickIds: new Set([clickId]),
      });
      accessAccumulatorMap.set(profileId, profileAccesses);
      continue;
    }

    current.accessCount += 1;
    current.history.push(history);
    if (visitedAt < current.firstSeenAt) current.firstSeenAt = visitedAt;
    if (visitedAt > current.lastSeenAt) {
      current.lastSeenAt = visitedAt;
      current.clickId = clickId;
      if (visitCountry !== 'XX') current.country = visitCountry;
    } else if (current.country === 'XX' && visitCountry !== 'XX') {
      current.country = visitCountry;
    }
    if (
      connectionPriority[visitConnection] >
      connectionPriority[current.connectionType]
    ) {
      current.connectionType = visitConnection;
    }
    if (!current.seenClickIds.has(clickId)) {
      current.seenClickIds.add(clickId);
      current.bridgeView ||= history.bridgeView;
      current.bridgeToVsl ||= history.bridgeToVsl;
      current.vslView ||= Boolean(journey?.vslView);
      current.vslToCheckout ||= Boolean(journey?.vslToCheckout);
      current.checkout ||= history.checkout;
      current.sales += order.sales;
      current.commission += order.commission;
      current.producerVariant ||= String(journey?.producerVariant || '');
      current.producerProduct ||= String(journey?.producerProduct || '');
    }
  }

  const accessMap = new Map<string, ProfileAccess[]>();
  for (const [profileId, profileAccesses] of accessAccumulatorMap) {
    accessMap.set(
      profileId,
      Array.from(profileAccesses.values())
        .map(({ seenClickIds: _seenClickIds, ...access }) => ({
          ...access,
          history: access.history.sort((first, second) =>
            second.visitedAt.localeCompare(first.visitedAt),
          ),
        }))
        .sort((first, second) =>
          second.lastSeenAt.localeCompare(first.lastSeenAt),
        ),
    );
  }

  const allMetrics = profiles.map((profile): ProfileMetrics => {
    const count = (type: FunnelEventType) =>
      eventMap.get(`${profile.id}:${type}`) ?? 0;
    const bridgeViews = count('bridge_view');
    const bridgeToVsl = count('bridge_to_vsl');
    const vslViews = count('vsl_view');
    const vslToCheckout = count('vsl_to_checkout');
    const checkouts = count('checkout');
    const order = orderMap.get(profile.id) ?? { sales: 0, commission: 0 };
    return {
      ...profile,
      bridgeViews,
      bridgeToVsl,
      vslViews,
      vslToCheckout,
      checkouts,
      sales: order.sales,
      commission: order.commission,
      passageRate: percentage(bridgeToVsl, bridgeViews),
      escapeRate: percentage(
        Math.max(bridgeViews - bridgeToVsl, 0),
        bridgeViews,
      ),
      checkoutRate: percentage(checkouts, vslViews || bridgeToVsl),
      conversionRate: percentage(order.sales, bridgeViews),
      countries: countryMap.get(profile.id) ?? [],
      accesses: accessMap.get(profile.id) ?? [],
      trafficSeries: profileTrafficSeries.get(profile.id) ?? [],
    };
  });
  const metrics = allMetrics.filter((profile) => profile.active);
  const unattributedVisitors =
    eventMap.get(`${UNATTRIBUTED_PROFILE_ID}:bridge_view`) ?? 0;
  const unattributedAccesses = accessMap.get(UNATTRIBUTED_PROFILE_ID) ?? [];

  const totals = allMetrics.reduce(
    (sum, profile) => ({
      bridgeViews: sum.bridgeViews + profile.bridgeViews,
      bridgeToVsl: sum.bridgeToVsl + profile.bridgeToVsl,
      vslViews: sum.vslViews + profile.vslViews,
      vslToCheckout: sum.vslToCheckout + profile.vslToCheckout,
      checkouts: sum.checkouts + profile.checkouts,
      sales: sum.sales + profile.sales,
      commission: sum.commission + profile.commission,
    }),
    {
      bridgeViews: 0,
      bridgeToVsl: 0,
      vslViews: 0,
      vslToCheckout: 0,
      checkouts: 0,
      sales: 0,
      commission: 0,
    },
  );
  totals.sales += unattributedSales;
  totals.commission += unattributedCommission;
  totals.bridgeViews += unattributedVisitors;

  const previousEventMap = new Map<string, number>();
  for (const row of previousEventRows) {
    previousEventMap.set(String(row.eventType), Number(row.amount));
  }
  const previousOrders = previousOrderRows[0];
  const comparison =
    comparisonStart && comparisonEnd
      ? {
          bridgeViews: previousEventMap.get('bridge_view') ?? 0,
          bridgeToVsl: previousEventMap.get('bridge_to_vsl') ?? 0,
          checkouts: previousEventMap.get('checkout') ?? 0,
          sales: Number(previousOrders?.sales ?? 0),
          commission: Number(previousOrders?.commission ?? 0),
        }
      : null;

  return {
    profiles: metrics,
    archivedProfiles: allMetrics.filter((profile) => !profile.active),
    trafficSeries,
    topCountries,
    monthlySales,
    monthlySalesTotal: monthlySales.reduce((sum, day) => sum + day.sales, 0),
    monthlyCommissionTotal: monthlySales.reduce(
      (sum, day) => sum + day.commission,
      0,
    ),
    monthlySellers,
    unattributedSales,
    unattributedCommission,
    unattributedVisitors,
    unattributedAccesses,
    recentSales,
    comparison,
    summary: {
      ...totals,
      passageRate: percentage(totals.bridgeToVsl, totals.bridgeViews),
      escapeRate: percentage(
        Math.max(totals.bridgeViews - totals.bridgeToVsl, 0),
        totals.bridgeViews,
      ),
      checkoutRate: percentage(
        totals.checkouts,
        totals.vslViews || totals.bridgeToVsl,
      ),
      conversionRate: percentage(totals.sales, totals.bridgeViews),
    },
  };
}

export async function getReportData(
  period: PeriodKey,
  customPeriod: CustomPeriod = {},
): Promise<ReportData> {
  const profiles = await listProfiles(false);
  if (!profiles.length) {
    return {
      pages: [],
      summary: {
        pages: 0,
        visitors: 0,
        passage: 0,
        checkouts: 0,
        sales: 0,
      },
    };
  }

  const profileIds = profiles.map((profile) => profile.id);
  const placeholders = profileIds.map(() => '?').join(', ');
  const { start, end } = periodRange(period, customPeriod);
  const eventConditions = [
    `profile_id IN (${placeholders})`,
    'is_bot = 0',
    `event_type IN ('bridge_view', 'bridge_to_vsl', 'checkout')`,
  ];
  const eventValues: ExecuteValues[] = [...profileIds];
  const orderConditions = [`profile_id IN (${placeholders})`];
  const orderValues: ExecuteValues[] = [...profileIds];
  const countryConditions = [
    `profile_id IN (${placeholders})`,
    'is_bot = 0',
    `event_type = 'bridge_view'`,
  ];
  const countryValues: ExecuteValues[] = [...profileIds];

  if (start) {
    eventConditions.push('created_at >= ?');
    eventValues.push(start);
    orderConditions.push('created_at >= ?');
    orderValues.push(start);
    countryConditions.push('created_at >= ?');
    countryValues.push(start);
  }
  if (end) {
    eventConditions.push('created_at < ?');
    eventValues.push(end);
    orderConditions.push('created_at < ?');
    orderValues.push(end);
    countryConditions.push('created_at < ?');
    countryValues.push(end);
  }

  const [dailyRows, orderRows, countryRows] = await Promise.all([
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId,
       DATE_FORMAT(
         DATE_SUB(
           STR_TO_DATE(SUBSTRING(created_at, 1, 19), '%Y-%m-%dT%H:%i:%s'),
           INTERVAL 3 HOUR
         ),
         '%Y-%m-%d'
       ) AS reportDate,
       COUNT(DISTINCT CASE WHEN event_type = 'bridge_view' THEN click_id END) AS visitors,
       COUNT(DISTINCT CASE WHEN event_type = 'bridge_to_vsl' THEN click_id END) AS passage,
       COUNT(DISTINCT CASE WHEN event_type = 'checkout' THEN click_id END) AS checkouts
       FROM events WHERE ${eventConditions.join(' AND ')}
       GROUP BY profile_id, reportDate
       ORDER BY reportDate ASC`,
      eventValues,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, COUNT(*) AS sales
       FROM orders WHERE ${orderConditions.join(' AND ')}
       GROUP BY profile_id`,
      orderValues,
    ),
    selectRows<DbRow[]>(
      `SELECT profile_id AS profileId, country,
       COUNT(DISTINCT click_id) AS visitors
       FROM events WHERE ${countryConditions.join(' AND ')}
       GROUP BY profile_id, country
       ORDER BY visitors DESC`,
      countryValues,
    ),
  ]);

  const brazilOffset = 3 * 60 * 60 * 1000;
  const localDateKey = (value: Date) =>
    new Date(value.getTime() - brazilOffset).toISOString().slice(0, 10);
  const firstDate = localDateKey(
    start ? new Date(start) : new Date(Date.now() - 29 * 86_400_000),
  );
  const lastDate = localDateKey(
    end ? new Date(new Date(end).getTime() - 1) : new Date(),
  );
  const dateKeys: Array<{ date: string; label: string }> = [];

  for (
    let cursor = new Date(`${firstDate}T00:00:00.000Z`);
    cursor <= new Date(`${lastDate}T00:00:00.000Z`);
    cursor = new Date(cursor.getTime() + 86_400_000)
  ) {
    const date = cursor.toISOString().slice(0, 10);
    dateKeys.push({ date, label: `${date.slice(8, 10)}/${date.slice(5, 7)}` });
  }

  const dailyByProfile = new Map<
    string,
    Map<string, { visitors: number; passage: number; checkouts: number }>
  >();
  for (const row of dailyRows) {
    const profileId = String(row.profileId);
    const daily = dailyByProfile.get(profileId) ?? new Map();
    daily.set(String(row.reportDate), {
      visitors: Number(row.visitors),
      passage: Number(row.passage),
      checkouts: Number(row.checkouts),
    });
    dailyByProfile.set(profileId, daily);
  }

  const salesByProfile = new Map(
    orderRows.map((row) => [String(row.profileId), Number(row.sales)]),
  );
  const countriesByProfile = new Map<
    string,
    Array<{ country: string; visitors: number }>
  >();
  for (const row of countryRows) {
    const profileId = String(row.profileId);
    const countries = countriesByProfile.get(profileId) ?? [];
    countries.push({
      country: String(row.country || 'XX'),
      visitors: Number(row.visitors),
    });
    countriesByProfile.set(profileId, countries);
  }

  const pages = profiles
    .map((profile): PageReport => {
      const daily = dailyByProfile.get(profile.id) ?? new Map();
      const days = dateKeys.map(({ date, label }): ReportDay => {
        const values = daily.get(date) ?? {
          visitors: 0,
          passage: 0,
          checkouts: 0,
        };
        return {
          date,
          label,
          visitors: values.visitors,
          passage: values.passage,
          passageRate: percentage(values.passage, values.visitors),
        };
      });
      const activeDays = days.filter((day) => day.visitors > 0);
      const bestDay = [...activeDays].sort(
        (first, second) =>
          second.visitors - first.visitors ||
          second.passage - first.passage ||
          second.date.localeCompare(first.date),
      )[0];
      const worstDay = [...activeDays].sort(
        (first, second) =>
          first.visitors - second.visitors ||
          first.passage - second.passage ||
          second.date.localeCompare(first.date),
      )[0];
      const visitors = days.reduce((sum, day) => sum + day.visitors, 0);
      const passage = days.reduce((sum, day) => sum + day.passage, 0);
      const checkouts = Array.from(daily.values()).reduce(
        (sum, day) => sum + day.checkouts,
        0,
      );

      return {
        id: profile.id,
        name: profile.name,
        niche: profile.niche,
        facebookProfile: profile.facebookProfile,
        offerName: profile.offerName,
        tags: profile.tags,
        visitors,
        passage,
        passageRate: percentage(passage, visitors),
        checkouts,
        sales: salesByProfile.get(profile.id) ?? 0,
        countries: countriesByProfile.get(profile.id) ?? [],
        days,
        bestDay: bestDay ?? null,
        worstDay: worstDay ?? null,
      };
    })
    .sort(
      (first, second) =>
        second.visitors - first.visitors || second.sales - first.sales,
    );

  return {
    pages,
    summary: pages.reduce(
      (summary, page) => ({
        pages: summary.pages + 1,
        visitors: summary.visitors + page.visitors,
        passage: summary.passage + page.passage,
        checkouts: summary.checkouts + page.checkouts,
        sales: summary.sales + page.sales,
      }),
      { pages: 0, visitors: 0, passage: 0, checkouts: 0, sales: 0 },
    ),
  };
}

/** Archives the responsible profile's pages in one atomic statement. */
export async function archiveOwnerPages(owner: string, expectedCount: number, archive: ArchiveReason) {
  await ensureDatabaseSchema();
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT id FROM profiles WHERE facebook_profile = ? AND active = 1 AND id <> ? FOR UPDATE',
      [owner, UNATTRIBUTED_PROFILE_ID],
    );
    if (rows.length !== expectedCount || !rows.length)
      throw new Error('As páginas deste perfil mudaram. Atualize a tela e confirme novamente.');
    const now = new Date().toISOString();
    await conn.execute(
      'UPDATE profiles SET active = 0, verification_at = NULL, messenger_blocked_at = NULL, zero_views_at = NULL, updated_at = ?, archived_at = ?, archive_reason = ?, archive_detail = ? WHERE facebook_profile = ? AND active = 1 AND id <> ?',
      [now, now, archive.reason, archive.detail, owner, UNATTRIBUTED_PROFILE_ID],
    );
    await conn.commit();
    return rows.length;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally { conn.release(); }
}

/** Restores the selected owner's archived pages atomically without replacing their identities or plans. */
export async function restoreOwnerPages(owner: string, expectedCount: number) {
  await ensureDatabaseSchema();
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT id FROM profiles WHERE facebook_profile = ? AND active = 0 AND id <> ? FOR UPDATE',
      [owner, UNATTRIBUTED_PROFILE_ID],
    );
    if (rows.length !== expectedCount || !rows.length)
      throw new Error('As páginas arquivadas deste perfil mudaram. Atualize a tela e confirme novamente.');
    await conn.execute(
      'UPDATE profiles SET active = 1, reactivated_at = ?, updated_at = ? WHERE facebook_profile = ? AND active = 0 AND id <> ?',
      [new Date().toISOString(), new Date().toISOString(), owner, UNATTRIBUTED_PROFILE_ID],
    );
    await conn.commit();
    return rows.length;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally { conn.release(); }
}
