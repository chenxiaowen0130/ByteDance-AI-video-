/**
 * One-time data migration script: SQLite → PostgreSQL
 *
 * Usage:
 *   SQLITE_DB_PATH=./data/aigc-commerce.db \
 *   DATABASE_URL=postgresql://user:pass@localhost:5432/aigc_commerce \
 *   tsx src/migrate-sqlite-to-pg.ts
 *
 * The PostgreSQL database must already exist and have all tables created
 * (run `pnpm db:migrate` first to apply drizzle-kit migrations).
 *
 * The script processes tables in dependency order and converts:
 *   - Integer booleans (0/1) → JS booleans (false/true)
 *   - NULL values are preserved as-is
 *   - All other columns are passed through unchanged
 *
 * Re-running is safe: rows with duplicate PKs are skipped via ON CONFLICT DO NOTHING.
 */

import { createClient } from '@libsql/client';
import { Pool } from 'pg';
import path from 'path';

const SQLITE_DB_PATH = process.env.SQLITE_DB_PATH ?? path.join(process.cwd(), 'data', 'aigc-commerce.db');
const DATABASE_URL = process.env.DATABASE_URL;
const BATCH_SIZE = 500;

if (!DATABASE_URL) {
  console.error('[migrate] ERROR: DATABASE_URL env var is required');
  process.exit(1);
}

const sqlite = createClient({ url: `file:${SQLITE_DB_PATH}` });
const pg = new Pool({ connectionString: DATABASE_URL });

// ── Column type info: which columns are integer booleans in SQLite ──────────
const BOOL_COLUMNS: Record<string, string[]> = {
  users: ['onboarding_completed'],
  plans: ['watermark_enabled', 'is_active'],
  subscriptions: ['cancel_at_period_end'],
  creative_templates: ['is_public'],
};

// Tables in dependency order (parents before children)
const TABLE_ORDER = [
  'users',
  'tenants',
  'plans',
  'api_keys',
  'projects',
  'subscriptions',
  'assets',
  'scripts',
  'viral_templates',
  'generated_assets',
  'render_jobs',
  'job_traces',
  'attribution_events',
  'cold_start_bundles',
  'compliance_reviews',
  'tts_jobs',
  'bgm_assignments',
  'clip_plans',
  'usage_records',
  'feedbacks',
  'team_invitations',
  'creative_templates',
] as const;

type Row = Record<string, unknown>;

function convertRow(tableName: string, row: Row): Row {
  const boolCols = BOOL_COLUMNS[tableName] ?? [];
  const converted: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (boolCols.includes(key) && value !== null) {
      converted[key] = value !== 0;
    } else {
      converted[key] = value;
    }
  }
  return converted;
}

async function migrateTable(tableName: string): Promise<number> {
  // Read column names from SQLite
  const pragmaResult = await sqlite.execute(`PRAGMA table_info(${tableName})`);
  if (pragmaResult.rows.length === 0) {
    console.log(`  [${tableName}] Table not found in SQLite — skipping`);
    return 0;
  }

  const columns = pragmaResult.rows.map((r) => r[1] as string);
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
  const colList = columns.map((c) => `"${c}"`).join(', ');
  const insertSql = `INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

  // Count rows
  const countResult = await sqlite.execute(`SELECT COUNT(*) as cnt FROM "${tableName}"`);
  const totalRows = Number(countResult.rows[0]?.[0] ?? 0);
  if (totalRows === 0) {
    console.log(`  [${tableName}] Empty — skipping`);
    return 0;
  }

  console.log(`  [${tableName}] Migrating ${totalRows} rows...`);

  let offset = 0;
  let migrated = 0;

  while (offset < totalRows) {
    const result = await sqlite.execute(`SELECT * FROM "${tableName}" LIMIT ${BATCH_SIZE} OFFSET ${offset}`);
    if (result.rows.length === 0) break;

    const client = await pg.connect();
    try {
      await client.query('BEGIN');
      for (const sqliteRow of result.rows) {
        // libsql returns rows as arrays indexed by column position
        const rowObj: Row = {};
        for (let i = 0; i < columns.length; i++) {
          rowObj[columns[i]!] = sqliteRow[i] as unknown;
        }
        const converted = convertRow(tableName, rowObj);
        const values = columns.map((col) => converted[col] ?? null);
        await client.query(insertSql, values);
        migrated++;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    offset += BATCH_SIZE;
    process.stdout.write(`\r  [${tableName}] ${Math.min(offset, totalRows)}/${totalRows}`);
  }

  process.stdout.write('\n');
  return migrated;
}

async function main(): Promise<void> {
  console.log(`\n[migrate-sqlite-to-pg] Starting migration`);
  console.log(`  Source: ${SQLITE_DB_PATH}`);
  console.log(`  Target: ${DATABASE_URL!.replace(/:[^:@]*@/, ':***@')}`);
  console.log('');

  // Verify PG connection
  await pg.query('SELECT 1');
  console.log('[migrate-sqlite-to-pg] PostgreSQL connection OK\n');

  let totalMigrated = 0;
  for (const table of TABLE_ORDER) {
    try {
      const count = await migrateTable(table);
      totalMigrated += count;
    } catch (err) {
      console.error(`\n[migrate-sqlite-to-pg] ERROR on table "${table}":`, err);
      console.error('Aborting migration. Fix the error and re-run (already migrated rows will be skipped).');
      process.exit(1);
    }
  }

  console.log(`\n[migrate-sqlite-to-pg] Done! Migrated ${totalMigrated} rows total.`);
  await pg.end();
  sqlite.close();
}

main().catch((err) => {
  console.error('[migrate-sqlite-to-pg] Fatal error:', err);
  process.exit(1);
});
