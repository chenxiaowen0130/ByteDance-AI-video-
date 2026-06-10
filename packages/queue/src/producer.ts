import { getQueueAdapter } from './adapter-singleton';
import type {
  ScriptGenerationJob,
  SceneGenerationJob,
  TtsSynthesisJob,
  RenderExecutionJob,
  ComplianceCheckJob,
  ClipAssemblyJob,
  ColdStartBundleJob,
  AssetEmbeddingJob,
} from './types';
import { Queues } from './types';

function adapter() {
  return getQueueAdapter();
}

export async function enqueueScriptGeneration(job: ScriptGenerationJob): Promise<string> {
  return adapter().enqueue(Queues.SCRIPT_GENERATION, job, { jobId: `script-gen-${job.scriptId}`, attempts: 3 });
}

export async function enqueueSceneGeneration(job: SceneGenerationJob): Promise<string> {
  return adapter().enqueue(Queues.SCENE_GENERATION, job, { jobId: `scene-gen-${job.scriptId}-${job.sceneIndex}`, attempts: 3 });
}

export async function enqueueTtsSynthesis(job: TtsSynthesisJob): Promise<string> {
  return adapter().enqueue(Queues.TTS_SYNTHESIS, job, { jobId: `tts-${job.ttsJobId}`, attempts: 3 });
}

export async function enqueueRenderExecution(job: RenderExecutionJob): Promise<string> {
  return adapter().enqueue(Queues.RENDER_EXECUTION, job, { jobId: `render-${job.jobId}`, attempts: 2 });
}

export async function enqueueComplianceCheck(job: ComplianceCheckJob): Promise<string> {
  return adapter().enqueue(Queues.COMPLIANCE_CHECK, job, { jobId: `compliance-${job.reviewId}`, attempts: 2 });
}

export async function enqueueClipAssembly(job: ClipAssemblyJob): Promise<string> {
  return adapter().enqueue(Queues.CLIP_ASSEMBLY, job, { jobId: `clip-${job.planId}`, attempts: 2 });
}

export async function enqueueColdStartBundle(job: ColdStartBundleJob): Promise<string> {
  return adapter().enqueue(Queues.COLD_START_BUNDLE, job, { jobId: `coldstart-${job.bundleId}`, attempts: 2 });
}

export async function enqueueAssetEmbedding(job: AssetEmbeddingJob): Promise<string> {
  return adapter().enqueue(Queues.ASSET_EMBEDDING, job, { jobId: `embed-${job.assetId}`, attempts: 1 });
}
