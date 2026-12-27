import 'dotenv/config';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const env = process.env;
const sql = name => readFileSync(new URL('../../database/' + name + '.sql', import.meta.url), 'utf8');
const tables = ['users', 'tree_hole_questions', 'couple_trees', 'tree_daily_actions',
  'tree_hole_answers', 'shop_items', 'shop_orders', 'user_items', 'tree_logs'];

export function client(schema = env.DB_SCHEMA || 'public') {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw Error('DB_SCHEMA 格式错误');
  return new pg.Client({
    host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 5432),
    database: env.DB_NAME || 'love_tree', user: env.DB_USER || 'love_tree',
    password: env.DB_PASSWORD || '', options: '-c search_path=' + schema
  });
}

async function importSQLite(db, path) {
  const { DatabaseSync } = await import('node:sqlite');
  const src = new DatabaseSync(path, { readOnly: true });
  try {
    src.exec('BEGIN');
    // TypeORM 在 SQLite 中以 UTC 字符串存储日期。
    await db.query("SET LOCAL TIME ZONE 'UTC'");
    await db.query('LOCK TABLE ' + tables.join(', ') + ' IN ACCESS EXCLUSIVE MODE');
    for (const table of tables) {
      if ((await db.query('SELECT 1 FROM ' + table + ' LIMIT 1')).rowCount) {
        throw Error('目标表非空，取消导入：' + table);
      }
    }
    for (const table of tables) {
      const fields = src.prepare('PRAGMA table_info(' + table + ')').all().map(c => c.name);
      const columns = fields.map(pg.escapeIdentifier).join(',');
      const args = fields.map((_, i) => '$' + (i + 1)).join(',');
      const insert = 'INSERT INTO ' + table + ' (' + columns + ') VALUES (' + args + ')';
      let count = 0;
      for (const row of src.prepare('SELECT * FROM ' + table).iterate()) {
        await db.query(insert, fields.map(key => row[key]));
        count++;
      }
      const { rows: [summary] } = await db.query('SELECT count(*)::int AS n FROM ' + table);
      if (summary.n !== count) throw Error('记录数量不一致：' + table);
      const seq = src.prepare('SELECT seq FROM sqlite_sequence WHERE name=?').get(table);
      if (seq) {
        const next = Math.max(seq.seq, src.prepare('SELECT max(id) AS n FROM ' + table).get().n) + 1;
        if (!Number.isSafeInteger(next)) throw Error('自增编号超出范围');
        await db.query('ALTER TABLE ' + table + ' ALTER COLUMN id RESTART WITH ' + next);
      }
      console.log(table, count);
    }
  } finally {
    src.close();
  }
}

export async function initialize(db, { source, demo = false, migrate = false } = {}) {
  await db.query('BEGIN');
  try {
    await db.query(sql('schema'));
    if (source) await importSQLite(db, source);
    else if (!migrate) {
      await db.query(sql('seed'));
      if (demo) await db.query(sql('demo'));
    }
    await db.query(sql('snapshots'));
    await db.query('COMMIT');
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , mode, path] = process.argv;
  if (!['import', 'init', 'migrate'].includes(mode)) throw Error('请使用 db:init 或 db:import');
  const db = client();
  await db.connect();
  try {
    await initialize(db, {
      migrate: mode === 'migrate',
      source: mode === 'import' ? path || './data/love-tree.sqlite' : undefined,
      demo: env.NODE_ENV !== 'production' && env.DEMO_LOGIN !== 'false'
    });
    console.log('PostgreSQL 数据库已就绪');
  } finally {
    await db.end();
  }
}
