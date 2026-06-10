/**
 * Vector store singleton — wraps SqliteVectorProvider with DB-backed warm-up.
 *
 * At startup, loads all existing embeddings from the `assets` table.
 * After each new embedding, upserts into the in-memory store.
 *
 * Future: swap to PgVectorProvider when DATABASE_URL is set (requires pg.Pool).
 */

import { SqliteVectorProvider } from 'rag';
import type { VectorRecord } from 'rag';
import type { Db } from 'db';
import { assets } from 'db';

let _provider: SqliteVectorProvider | null = null;

export function getVectorProvider(): SqliteVectorProvider {
  if (!_provider) {
    _provider = new SqliteVectorProvider();
  }
  return _provider;
}

/**
 * Warm up the vector store from the `assets` table.
 * Call once at server startup after DB init.
 */
export async function warmupVectorStore(db: Db): Promise<void> {
  const provider = getVectorProvider();
  const t0 = Date.now();

  try {
    const rows = await db
      .select({
        id: assets.id,
        embedding: assets.embedding,
      })
      .from(assets)
      .limit(100_000);

    let loaded = 0;
    for (const row of rows) {
      if (!row.embedding) continue;
      try {
        const vector = JSON.parse(row.embedding) as number[];
        if (Array.isArray(vector) && vector.length > 0 && vector.every((v) => Number.isFinite(v))) {
          const record: VectorRecord = {
            id: row.id,
            embedding: vector,
          };
          provider.upsert(record);
          loaded++;
        }
      } catch {
        // Skip malformed embeddings
      }
    }

    console.log(`[VectorStore] Warm-up complete: loaded ${loaded} embeddings in ${Date.now() - t0}ms`);
  } catch (err) {
    console.warn('[VectorStore] Warm-up failed (non-fatal):', err instanceof Error ? err.message : err);
  }
}

/**
 * Upsert a single asset embedding into the vector store.
 * Call after generating or updating an embedding.
 */
export function upsertAssetEmbedding(assetId: string, embedding: number[]): void {
  const provider = getVectorProvider();
  provider.upsert({ id: assetId, embedding });
}
