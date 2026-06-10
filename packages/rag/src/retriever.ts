/**
 * Hybrid RAG retriever — combines vector (cosine similarity) and keyword (BM25-like) search
 * with re-ranking to retrieve the most relevant context for LLM prompts.
 */

import type { VectorSearchProvider } from 'shared';

export interface RetrievalResult {
  id: string;
  content: string;
  score: number;        // 0–1, higher = more relevant
  source: 'asset' | 'script' | 'template' | 'compliance';
  metadata?: Record<string, unknown>;
}

export interface RetrievalOptions {
  k?: number;           // Number of results to return
  minScore?: number;     // Minimum score threshold
  vectorWeight?: number; // Weight for vector similarity (0–1), rest goes to keyword
}

/**
 * Simple keyword scorer using term frequency overlap.
 */
function keywordScore(query: string, content: string): number {
  const queryTerms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
  if (queryTerms.length === 0) return 0;
  const contentLower = content.toLowerCase();
  let matches = 0;
  for (const term of queryTerms) {
    if (contentLower.includes(term)) matches++;
  }
  return matches / queryTerms.length;
}

export class HybridRetriever {
  private vectorSearch: VectorSearchProvider;
  private contentStore = new Map<string, { content: string; source: RetrievalResult['source']; metadata?: Record<string, unknown> }>();

  constructor(vectorSearch: VectorSearchProvider) {
    this.vectorSearch = vectorSearch;
  }

  /** Index a text chunk with its embedding vector */
  async index(
    id: string,
    content: string,
    vector: number[],
    source: RetrievalResult['source'],
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.vectorSearch.upsert(id, vector, { content, source, ...metadata });
    this.contentStore.set(id, { content, source, metadata });
  }

  /** Hybrid search: vector + keyword → re-ranked results */
  async search(query: string, queryVector: number[], opts: RetrievalOptions = {}): Promise<RetrievalResult[]> {
    const k = opts.k ?? 5;
    const minScore = opts.minScore ?? 0.3;
    const vectorWeight = opts.vectorWeight ?? 0.6;
    const keywordWeight = 1 - vectorWeight;

    // Vector search
    const vectorResults = await this.vectorSearch.search(queryVector, k * 3);

    // Keyword scoring + re-ranking
    const hybridResults: RetrievalResult[] = [];
    for (const vr of vectorResults) {
      const stored = this.contentStore.get(vr.id);
      if (!stored) continue;

      const kwScore = keywordScore(query, stored.content);
      const hybridScore = vectorWeight * vr.score + keywordWeight * kwScore;

      if (hybridScore >= minScore) {
        hybridResults.push({
          id: vr.id,
          content: stored.content,
          score: hybridScore,
          source: stored.source,
          metadata: stored.metadata,
        });
      }
    }

    hybridResults.sort((a, b) => b.score - a.score);
    return hybridResults.slice(0, k);
  }

  get count(): Promise<number> {
    return this.vectorSearch.count();
  }
}
