/**
 * Asset embedding processor — canonical implementation.
 *
 * Generates vector embeddings for uploaded assets to enable
 * semantic similarity search in the RAG pipeline.
 */

import { db, assets } from 'db';
import { eq } from 'drizzle-orm';
import type { AssetEmbeddingJob } from 'queue';
import { writeTrace } from '../lib/trace';

export interface AssetEmbeddingProcessorDeps {
  /** Build a text representation of the asset for embedding generation. */
  buildEmbeddingText: (meta: {
    fileName: string;
    description?: string;
    category?: string;
    tags?: string[];
  }) => string;
  /** Generate an embedding vector from text. */
  embedText: (text: string) => Promise<number[]>;
  /** Upsert embedding into in-memory vector store for fast similarity search. */
  upsertToVectorStore?: (assetId: string, embedding: number[]) => void;
  /** Parse metadata JSON string. */
  parseMetadata: (raw: string | null) => Record<string, unknown>;
}

export async function processAssetEmbedding(
  job: AssetEmbeddingJob,
  deps: AssetEmbeddingProcessorDeps,
): Promise<void> {
  const t0 = Date.now();

  try {
    const [asset] = await db.select().from(assets).where(eq(assets.id, job.assetId));
    if (!asset) {
      await writeTrace(job.assetId, 'asset_embedding', 'failed', {
        errorMessage: 'Asset not found',
      });
      return;
    }

    const meta = deps.parseMetadata(asset.metadata);
    const text = deps.buildEmbeddingText({
      fileName: asset.fileName,
      description: meta.description as string | undefined,
      category: meta.category as string | undefined,
      tags: meta.tags as string[] | undefined,
    });

    const embedding = await deps.embedText(text);
    await db.update(assets).set({ embedding: JSON.stringify(embedding) }).where(eq(assets.id, job.assetId));

    // Write-through to in-memory vector store for fast similarity search
    try {
      deps.upsertToVectorStore?.(job.assetId, embedding);
    } catch (err) {
      console.warn('[AssetEmbedding] Vector store upsert failed (non-fatal):', err instanceof Error ? err.message : err);
    }

    await writeTrace(job.assetId, 'asset_embedding', 'completed', { latencyMs: Date.now() - t0 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await writeTrace(job.assetId, 'asset_embedding', 'failed', { errorMessage: message, latencyMs: Date.now() - t0 });
    throw err;
  }
}
