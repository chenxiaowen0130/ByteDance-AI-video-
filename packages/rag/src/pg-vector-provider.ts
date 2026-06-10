/**
 * pgvector-backed VectorSearchProvider.
 *
 * Requires the PostgreSQL `vector` extension and a `vector_embeddings` table.
 * Call `createPgVectorTable(pool)` once on startup (idempotent) to ensure
 * the extension and table exist.
 *
 * Index recommendation (run once after table creation for large datasets):
 *   CREATE INDEX ON vector_embeddings USING hnsw (embedding vector_cosine_ops);
 */

import type { Pool } from 'pg';
import type { VectorSearchProvider, SearchResult } from 'shared';

export class PgVectorProvider implements VectorSearchProvider {
  private readonly pool: Pool;
  private readonly tableName: string;

  constructor(
    pool: Pool,
    tableName = 'vector_embeddings',
  ) {
    this.pool = pool;
    this.tableName = tableName;
  }

  async upsert(id: string, vector: number[], metadata?: Record<string, unknown>): Promise<void> {
    const embedding = `[${vector.join(',')}]`;
    const meta = JSON.stringify(metadata ?? {});
    await this.pool.query(
      `INSERT INTO "${this.tableName}" (id, embedding, metadata)
       VALUES ($1, $2::vector, $3)
       ON CONFLICT (id)
       DO UPDATE SET embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata`,
      [id, embedding, meta],
    );
  }

  async search(queryVector: number[], k: number): Promise<SearchResult[]> {
    const embedding = `[${queryVector.join(',')}]`;
    const result = await this.pool.query<{ id: string; score: number; metadata: string }>(
      `SELECT id,
              1 - (embedding <=> $1::vector) AS score,
              metadata
       FROM "${this.tableName}"
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      [embedding, k],
    );
    return result.rows.map((row) => ({
      id: row.id,
      score: Number(row.score),
      metadata: JSON.parse(row.metadata) as Record<string, unknown>,
    }));
  }

  async delete(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM "${this.tableName}" WHERE id = $1`, [id]);
  }

  async count(): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "${this.tableName}"`,
    );
    return parseInt(result.rows[0]?.count ?? '0', 10);
  }
}

/**
 * Idempotent helper: creates the `vector` extension and the embeddings table
 * if they do not already exist. Call once at server startup.
 */
export async function createPgVectorTable(
  pool: Pool,
  tableName = 'vector_embeddings',
  dimensions = 1536,
): Promise<void> {
  await pool.query('CREATE EXTENSION IF NOT EXISTS vector');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "${tableName}" (
      id          TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL DEFAULT 'asset',
      embedding   vector(${dimensions}) NOT NULL,
      metadata    TEXT NOT NULL DEFAULT '{}',
      created_at  BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT * 1000
    )
  `);
}
