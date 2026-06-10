/**
 * job-processors — Shared background job processor implementations.
 *
 * These functions are the single source of truth consumed by both
 * `apps/server` (in-memory queue handler) and `apps/worker` (BullMQ worker).
 *
 * ## Architecture
 *
 * Each processor receives:
 *   1. Typed job data (from `packages/queue`)
 *   2. A `Deps` object with injectable dependencies
 *
 * Processors are pure: they do NOT import env-config, metrics, or
 * server/worker-specific modules. Callers inject those at call time.
 */

// Shared utilities (no deps needed)
export { writeTrace } from './lib/trace';

// Production render deps (wires queue + video-engine into agent-core)
export { createProductionRenderDeps } from './render-deps';

// Processor implementations
export { processScriptGeneration, type ScriptProcessorDeps } from './processors/script-processor';
export { processRenderJob, type ProgressEmitter, type RenderProcessorDeps } from './processors/render-processor';
export { processComplianceCheck, type ComplianceProcessorDeps, type ComplianceResult } from './processors/compliance-processor';
export { processTtsSynthesis, type TtsProcessorDeps } from './processors/tts-processor';
export { processAssetEmbedding, type AssetEmbeddingProcessorDeps } from './processors/asset-embedding-processor';
