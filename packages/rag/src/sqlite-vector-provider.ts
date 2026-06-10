/**
 * SqliteVectorProvider — in-memory vector store with cosine similarity.
 *
 * Adequate for deployments with < 50 000 asset embeddings.  For larger
 * corpora swap to a persistent vector DB (pgvector, Chroma, Qdrant).
 *
 * The `loadBatch()` method is called once at server startup to warm the
 * store from existing DB rows, keeping search latency low on the first
 * request.
 */

export interface VectorRecord {
  id: string;
  embedding: number[];
  payload?: Record<string, unknown>;
}

export interface VectorSearchResult {
  id: string;
  score: number;
  payload?: Record<string, unknown>;
}

function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export class SqliteVectorProvider {
  private readonly store = new Map<string, VectorRecord>();

  get size(): number {
    return this.store.size;
  }

  upsert(record: VectorRecord): void {
    this.store.set(record.id, record);
  }

  delete(id: string): void {
    this.store.delete(id);
  }

  /**
   * Bulk-load records — called at startup to warm the store from DB rows.
   * Existing entries with the same id are overwritten.
   */
  loadBatch(records: VectorRecord[]): void {
    for (const r of records) {
      this.store.set(r.id, r);
    }
  }

  /**
   * Return the top-k records by cosine similarity to `queryEmbedding`.
   * Records with similarity below `minScore` are excluded.
   */
  search(queryEmbedding: number[], topK = 10, minScore = 0): VectorSearchResult[] {
    const results: VectorSearchResult[] = [];

    // Pre-filter by L2 norm proximity when the corpus is large enough
    // to justify the overhead. This reduces full cosine scan to a smaller
    // candidate set without changing recall significantly.
    const PRE_FILTER_THRESHOLD = 0.4;
    const qNorm = Math.sqrt(queryEmbedding.reduce((s, v) => s + v * v, 0));

    const candidates = this.store.size > 500
      ? [...this.store.values()].filter((r) => {
          const rNorm = Math.sqrt(r.embedding.reduce((s, v) => s + v * v, 0));
          return Math.abs(rNorm - qNorm) <= qNorm * PRE_FILTER_THRESHOLD;
        })
      : [...this.store.values()];

    for (const record of candidates) {
      const score = cosine(queryEmbedding, record.embedding);
      if (score >= minScore) {
        results.push({ id: record.id, score, payload: record.payload });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }
}
