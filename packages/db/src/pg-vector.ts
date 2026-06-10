/**
 * pgvector custom column type for Drizzle ORM.
 *
 * Requires the `vector` extension in PostgreSQL:
 *   CREATE EXTENSION IF NOT EXISTS vector;
 *
 * Usage:
 *   pgVector('embedding', { dimensions: 1536 })
 *
 * After generating migrations, add an HNSW index manually (or via raw SQL migration):
 *   CREATE INDEX ON vector_embeddings USING hnsw (embedding vector_cosine_ops);
 */

import { customType } from 'drizzle-orm/pg-core';

export const pgVector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions?: number };
}>({
  dataType(config) {
    return `vector(${config?.dimensions ?? 1536})`;
  },
  toDriver(value: number[]) {
    return `[${value.join(',')}]`;
  },
  fromDriver(value: string) {
    // pgvector returns format: '[1.0,2.0,3.0]'
    return value.slice(1, -1).split(',').map(Number);
  },
});
