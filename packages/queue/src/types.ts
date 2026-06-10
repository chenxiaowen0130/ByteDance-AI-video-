/** Queue job type definitions — shared between server (producer) and worker (consumer). */

export const Queues = {
  SCRIPT_GENERATION: 'script-generation',
  SCENE_GENERATION: 'scene-generation',
  TTS_SYNTHESIS: 'tts-synthesis',
  RENDER_EXECUTION: 'render-execution',
  /** Dedicated heavy-render queue — consumed by workers with WORKER_TYPE=render */
  RENDER_EXECUTION_HEAVY: 'render-execution-heavy',
  COMPLIANCE_CHECK: 'compliance-check',
  CLIP_ASSEMBLY: 'clip-assembly',
  COLD_START_BUNDLE: 'cold-start-bundle',
  ASSET_EMBEDDING: 'asset-embedding',
} as const;

export interface ScriptGenerationJob {
  scriptId: string;
  projectId: string;
  prompt: string;
  productTitle: string;
  productCategory: string;
  tone: string;
  targetAudience: string;
  durationTarget: number;
  stylePreset: string;
}

export interface SceneGenerationJob {
  scriptId: string;
  sceneIndex: number;
  prompt: string;
  type: 'image' | 'video';
}

export interface TtsSynthesisJob {
  ttsJobId: string;
  scriptId: string;
  voiceType: string;
  speedRatio: number;
}

export interface RenderExecutionJob {
  jobId: string;
  correlationId: string;
  projectId: string;
  scriptId: string;
  compositionJson: string;
  outputFormat: string;
  outputResolution: string;
}

export interface ComplianceCheckJob {
  reviewId: string;
  scriptId: string;
  scriptContent: string;
}

export interface ClipAssemblyJob {
  planId: string;
  scriptId: string;
  projectId: string;
}

export interface ColdStartBundleJob {
  bundleId: string;
  projectId: string;
  variantIndex: number;
  prompt: string;
}

export interface AssetEmbeddingJob {
  assetId: string;
}
