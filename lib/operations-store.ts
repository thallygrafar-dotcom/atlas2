import {
  createPool,
  type Pool,
  type PoolConnection,
  type RowDataPacket,
} from 'mysql2/promise';
import { blankOperation, type OperationState } from './operations-model';
import { ensureDatabaseSchema } from '@/db';
import { applyReactivationDates } from './operations-resume';

const globalOps = globalThis as typeof globalThis & {
  atlasOpsPool?: Pool;
  atlasOpsInit?: Promise<void>;
};
function pool() {
  return (globalOps.atlasOpsPool ||= createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? {} : undefined,
    connectionLimit: 3,
  }));
}
async function init() {
  return (globalOps.atlasOpsInit ||= (async () => {
    await ensureDatabaseSchema();
    await pool().query(
      `CREATE TABLE IF NOT EXISTS atlas_operations (id VARCHAR(40) PRIMARY KEY, revision INT NOT NULL DEFAULT 0, payload LONGTEXT NOT NULL, updated_at VARCHAR(30) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    await pool().query(
      `CREATE TABLE IF NOT EXISTS atlas_operations_snapshots (id VARCHAR(36) PRIMARY KEY, revision INT NOT NULL, payload LONGTEXT NOT NULL, created_at VARCHAR(30) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    await pool().execute(
      'INSERT IGNORE INTO atlas_operations (id, revision, payload, updated_at) VALUES (?, 0, ?, ?)',
      ['main', JSON.stringify(blankOperation()), new Date().toISOString()],
    );
  })().catch((e) => {
    globalOps.atlasOpsInit = undefined;
    throw e;
  }));
}
export async function readOperation() {
  await init();
  const [rows] = await pool().execute<RowDataPacket[]>(
    'SELECT revision, payload FROM atlas_operations WHERE id = ?',
    ['main'],
  );
  const state = JSON.parse(String(rows[0].payload)) as OperationState;
  const [reactivations] = await pool().execute<RowDataPacket[]>('SELECT id, reactivated_at FROM profiles WHERE active = 1 AND reactivated_at IS NOT NULL');
  applyReactivationDates(state, reactivations as { id: string; reactivated_at: string }[]);
  return { revision: Number(rows[0].revision), state };
}
export async function mutateOperation(
  revision: number,
  mutate: (state: OperationState, conn: PoolConnection) => void | Promise<void>,
) {
  await init();
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT revision, payload FROM atlas_operations WHERE id = ? FOR UPDATE',
      ['main'],
    );
    if (Number(rows[0].revision) !== revision)
      throw new Error(
        'Os dados mudaram em outra aba. Atualize a tela e tente novamente.',
      );
    const state = JSON.parse(String(rows[0].payload)) as OperationState;
    const [reactivations] = await conn.execute<RowDataPacket[]>('SELECT id, reactivated_at FROM profiles WHERE active = 1 AND reactivated_at IS NOT NULL');
    applyReactivationDates(state, reactivations as { id: string; reactivated_at: string }[]);
    await mutate(state, conn);
    const payload = JSON.stringify(state);
    if (payload.length > 15_000_000)
      throw new Error('Limite de dados atingido.');
    // The main row lock serializes writers. Replacing the backup in this
    // transaction keeps one recoverable previous version, including on failure.
    await conn.execute('DELETE FROM atlas_operations_snapshots');
    await conn.execute(
      'INSERT INTO atlas_operations_snapshots (id, revision, payload, created_at) VALUES (?, ?, ?, ?)',
      [
        crypto.randomUUID(),
        revision,
        rows[0].payload,
        new Date().toISOString(),
      ],
    );
    await conn.execute(
      'UPDATE atlas_operations SET revision = revision + 1, payload = ?, updated_at = ? WHERE id = ?',
      [payload, new Date().toISOString(), 'main'],
    );
    await conn.commit();
    return { revision: revision + 1, state };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
export async function financeOrders(month: string) {
  const start = new Date(`${month}-01T00:00:00-03:00`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const [rows] = await pool().execute<RowDataPacket[]>(
    `SELECT currency, order_status AS status, COUNT(*) AS sales, SUM(commission_amount) AS amount FROM orders WHERE created_at >= ? AND created_at < ? GROUP BY currency, order_status`,
    [start.toISOString(), end.toISOString()],
  );
  return rows.map((r) => ({
    currency: String(r.currency || 'USD'),
    status: String(r.status),
    sales: Number(r.sales),
    amount: Number(r.amount),
  }));
}

export async function operationProfileSales() {
  const [rows] = await pool().execute<RowDataPacket[]>(
    `SELECT profile_id AS profileId, COUNT(*) AS sales
     FROM orders
     GROUP BY profile_id`,
  );
  return Object.fromEntries(
    rows.map((row) => [String(row.profileId), Number(row.sales)]),
  );
}
