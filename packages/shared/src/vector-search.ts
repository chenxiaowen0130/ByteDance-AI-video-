/**
 * Vector search abstraction.
 *
 * The current InMemoryVectorSearch scans all vectors via JS-side cosine
 * similarity — fine for <10K assets. This interface exists so a pgvector
 * or Pinecone-backed implementation can be swapped in without route changes.
 */

export interface SearchResult {
  id: string;
  score: number; // 0–1, higher = more similar
  metadata?: Record<string, unknown>;
}

export interface VectorSearchProvider {
  /** Index a new vector (or update if id already exists) */
  upsert(id: string, vector: number[], metadata?: Record<string, unknown>): Promise<void>;

  /** Search for the k nearest neighbors */
  search(queryVector: number[], k: number): Promise<SearchResult[]>;

  /** Remove a vector from the index */
  delete(id: string): Promise<void>;

  /** Total number of indexed vectors */
  count(): Promise<number>;
}

/** Fallback in-memory implementation */
export class InMemoryVectorSearch implements VectorSearchProvider {
  private vectors = new Map<string, { vector: number[]; metadata?: Record<string, unknown> }>();

  async upsert(id: string, vector: number[], metadata?: Record<string, unknown>): Promise<void> {
    this.vectors.set(id, { vector, metadata });
  }

  async search(queryVector: number[], k: number): Promise<SearchResult[]> {
    function dot(a: number[], b: number[]): number {
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
      return sum;
    }
    function norm(a: number[]): number {
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
      return Math.sqrt(sum);
    }

    const results: SearchResult[] = [];
    for (const [id, entry] of this.vectors) {
      const score = dot(queryVector, entry.vector) / (norm(queryVector) * norm(entry.vector) + 1e-10);
      results.push({ id, score, metadata: entry.metadata });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, k);
  }

  async delete(id: string): Promise<void> {
    this.vectors.delete(id);
  }

  async count(): Promise<number> {
    return this.vectors.size;
  }
}
