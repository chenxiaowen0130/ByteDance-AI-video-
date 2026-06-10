export { WorkflowEngine } from './workflow/workflow-engine';
export { WorkflowExecutor } from './workflow/workflow-executor';
export { WorkflowContext } from './workflow/workflow-context';
export { WorkflowState } from './workflow/workflow-state';
export { WorkflowEventEmitter } from './workflow/workflow-events';
export { topologicalSort, getDependencies, getDependents } from './workflow/workflow-graph';
export type { WorkflowGraph } from './workflow/workflow-graph';
export type { WorkflowNode, NodeResult } from './workflow/workflow-node';
export type { WorkflowEdge, EdgeType } from './workflow/workflow-edge';
export { WorkflowError, SchemaValidationError, LLMError } from './workflow/workflow-error';
export type { NodeExecutionError } from './workflow/workflow-error';

export { WorkflowRuntime } from './runtime/workflow-runtime';
export type { WorkflowGenerateResult } from './runtime/workflow-runtime';
export type { WorkflowEventPayload, WorkflowEventListener } from './workflow/workflow-events';

export { createLLMClient } from './llm/llm-client';
export type { LLMProviderInterface } from './llm/llm-client';
export { withRetry } from './llm/retry';
export type { RetryOptions } from './llm/retry';
export { OpenAIProvider } from './llm/openai-provider';
export { VolcengineProvider } from './llm/volcengine-provider';
export { MockLLMProvider } from './llm/mock-provider';
export { ModelRouter } from './llm/model-router';
export { parseStructuredOutput } from './llm/structured-output';
export { renderPromptTemplate, buildPromptMessages } from './llm/prompt-template';

export { createScriptGenerationNode } from './nodes/script-generation-node';
export { createStoryboardGenerationNode } from './nodes/storyboard-generation-node';
export { createCompositionGenerationNode } from './nodes/composition-generation-node';
export { createRenderPlanningNode } from './nodes/render-planning-node';
// createRenderExecutionNode not exported from barrel — it requires
// RenderNodeDeps which are injected by app-layer code (server/worker).
// Client-side code should never construct render execution nodes.
export type { RenderNodeDeps } from './nodes/render-execution-node';

export type { UserInput, WorkflowStatus, GeneratedScript, WorkflowId } from './types/workflow-types';
export type { ScriptGenerationOutput, StoryboardGenerationOutput, CompositionGenerationOutput, RenderPlanningOutput, RenderExecutionOutput } from './types/node-types';
export type { LLMConfig, LLMRequest, LLMResponse, LLMMessage, ModelInfo, LLMProvider } from './types/llm-types';

export { UserInputSchema, WorkflowStatusSchema, WorkflowIdSchema, GeneratedScriptSchema } from './types/workflow-types';
export { ScriptGenerationOutputSchema, StoryboardGenerationOutputSchema, CompositionGenerationOutputSchema, RenderPlanningOutputSchema, RenderExecutionOutputSchema } from './types/node-types';
export { LLMConfigSchema, LLMRequestSchema, LLMResponseSchema, LLMProviderSchema } from './types/llm-types';

// ── Composition Builder ──────────────────────────────────────
export { buildCompositionFromScene, buildCompositionsFromScenes } from './composition/composition-builder';
export type { StylePreset, LayoutPreset } from './composition/composition-builder';
export { createGroupNode, createVideoNode, createTextNode, createShapeNode } from './composition/node-factory';
export { createFadeInAnimation, createSlideInAnimation, applyDefaultAnimations } from './composition/animation-generator';
