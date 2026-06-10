/**
 * Production RenderNodeDeps — injected into WorkflowRuntime by app-layer code.
 *
 * This is the ONLY place where queue and video-engine are wired into
 * the agent-core workflow. agent-core itself has zero references to
 * these workspace packages.
 */

import { enqueueRenderExecution } from 'queue';
import { renderCompositionToVideo } from 'video-engine';
import type { SceneComposition } from 'shared';
import type { RenderNodeDeps } from 'agent-core';

/**
 * Creates production RenderNodeDeps that delegate to the real
 * queue adapter and video rendering engine.
 */
export function createProductionRenderDeps(): RenderNodeDeps {
  return {
    enqueueRender: async (params: {
      jobId: string; correlationId: string; projectId: string; scriptId: string;
      compositionJson: string; outputFormat: string; outputResolution: string;
    }) => {
      return enqueueRenderExecution({
        jobId: params.jobId,
        correlationId: params.correlationId,
        projectId: params.projectId,
        scriptId: params.scriptId,
        compositionJson: params.compositionJson,
        outputFormat: params.outputFormat,
        outputResolution: params.outputResolution,
      });
    },

    renderDirectly: async (composition: unknown, outputFilePath: string) => {
      return renderCompositionToVideo(
        composition as SceneComposition,
        outputFilePath,
      );
    },
  };
}
