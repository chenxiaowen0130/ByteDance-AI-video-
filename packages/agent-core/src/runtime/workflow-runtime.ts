import { createLLMClient, type LLMProviderInterface } from '../llm/llm-client';
import type { LLMConfig } from '../types/llm-types';
import type { UserInput } from '../types/workflow-types';
import type { WorkflowState } from '../workflow/workflow-state';
import { WorkflowEngine } from '../workflow/workflow-engine';
import type { WorkflowGraph } from '../workflow/workflow-graph';
import { createScriptGenerationNode } from '../nodes/script-generation-node';
import { createStoryboardGenerationNode } from '../nodes/storyboard-generation-node';
import { createCompositionGenerationNode } from '../nodes/composition-generation-node';
import { createRenderPlanningNode } from '../nodes/render-planning-node';
import { createRenderExecutionNode, type RenderNodeDeps } from '../nodes/render-execution-node';
import { buildCompositionsFromScenes, type StylePreset } from '../composition/composition-builder';
import type { StoryboardGenerationOutput, ScriptGenerationOutput } from '../types/node-types';
import type { SceneComposition } from 'shared';

export interface WorkflowGenerateResult {
  state: WorkflowState;
  sceneCompositions: SceneComposition[];
  storyboard: StoryboardGenerationOutput | null;
  script: ScriptGenerationOutput | null;
}

/**
 * Builds the standard AI video generation workflow graph.
 *
 * Graph structure:
 *   ScriptGeneration → StoryboardGeneration → CompositionGeneration
 *     → RenderPlanning → RenderExecution
 *
 * Each edge is 'default' — sequential pipeline.
 * Supports conditional/retry edge types for future customization.
 */
function buildVideoWorkflowGraph(llm: LLMProviderInterface, renderDeps: RenderNodeDeps): WorkflowGraph {
  const nodes = [
    createScriptGenerationNode(llm),
    createStoryboardGenerationNode(llm),
    createCompositionGenerationNode(llm),
    createRenderPlanningNode(llm),
    createRenderExecutionNode(renderDeps),
  ];

  const edges = [
    { id: 'e1', from: 'script-generation', to: 'storyboard-generation', type: 'default' as const },
    { id: 'e2', from: 'storyboard-generation', to: 'composition-generation', type: 'default' as const },
    { id: 'e3', from: 'composition-generation', to: 'render-planning', type: 'default' as const },
    { id: 'e4', from: 'render-planning', to: 'render-execution', type: 'default' as const },
  ];

  return {
    id: 'video-workflow-v1',
    name: 'AI Video Generation Pipeline',
    description: 'Generates a complete video from a natural language prompt',
    nodes,
    edges,
    entryPointId: 'render-execution',
  };
}

/**
 * High-level runtime for the AI video generation workflow.
 * Takes a user prompt → runs the full pipeline → returns the result.
 */
export class WorkflowRuntime {
  private engine = new WorkflowEngine();
  private llm: LLMProviderInterface;
  private renderDeps: RenderNodeDeps;

  constructor(config: Partial<LLMConfig> | undefined, renderDeps: RenderNodeDeps) {
    const defaultConfig: LLMConfig = {
      provider: 'mock',
      apiKey: process.env.LLM_API_KEY ?? '',
      modelName: process.env.LLM_MODEL ?? 'gpt-4o',
      baseUrl: process.env.LLM_BASE_URL ?? '',
      maxTokens: 4096,
      temperature: 0.7,
    };
    const merged: LLMConfig = { ...defaultConfig, ...config };
    this.llm = createLLMClient(merged);
    this.renderDeps = renderDeps;
  }

  get events() {
    return this.engine.events;
  }

  /**
   * Runs the full video generation workflow from a natural language prompt.
   */
  async generateVideo(userInput: UserInput, correlationId?: string): Promise<WorkflowState> {
    const graph = buildVideoWorkflowGraph(this.llm, this.renderDeps);
    const state = await this.engine.run(graph, userInput, correlationId);
    return state;
  }

  /**
   * Generates a complete set of SceneCompositions from a user input.
   * This is the primary entry point for the Studio UI.
   *
   * Returns:
   *  - state: the full WorkflowState with all node results
   *  - sceneCompositions: ready-to-render SceneComposition[] built from the storyboard
   *  - storyboard: the raw storyboard output (for the storyboard panel UI)
   *  - script: the raw script output
   */
  async generateFromPrompt(
    prompt: string,
    options?: Partial<UserInput>,
    correlationId?: string,
  ): Promise<WorkflowGenerateResult> {
    const input: UserInput = {
      prompt,
      sceneCount: options?.sceneCount ?? 3,
      durationTarget: options?.durationTarget ?? 15,
      stylePreset: options?.stylePreset ?? 'commercial',
      productCategory: options?.productCategory ?? 'generic',
      tone: options?.tone ?? 'professional',
      targetAudience: options?.targetAudience ?? 'general',
    };

    const state = await this.generateVideo(input, correlationId);

    // Extract storyboard from completed workflow state
    const storyboardResult = state.nodeResults.get('storyboard-generation');
    const storyboard = (storyboardResult?.output as StoryboardGenerationOutput | undefined) ?? null;

    const scriptResult = state.nodeResults.get('script-generation');
    const script = (scriptResult?.output as ScriptGenerationOutput | undefined) ?? null;

    // Build SceneCompositions from storyboard scenes
    let sceneCompositions: SceneComposition[] = [];
    if (storyboard?.scenes && storyboard.scenes.length > 0) {
      const style = (input.stylePreset as StylePreset) ?? 'commercial';
      sceneCompositions = buildCompositionsFromScenes(storyboard.scenes, style);
    }

    return { state, sceneCompositions, storyboard, script };
  }
}
