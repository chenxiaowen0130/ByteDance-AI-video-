// Browser-safe entry point for agent-core.
// Excludes server-only modules (WorkflowRuntime, LLM providers,
// render nodes) that pull in Node.js APIs, rspack, etc.

// ── Composition Builder ──────────────────────────────────────
export { buildCompositionFromScene, buildCompositionsFromScenes } from './composition/composition-builder';
export type { StylePreset, LayoutPreset } from './composition/composition-builder';

// ── Types ────────────────────────────────────────────────────
export type { UserInput, WorkflowStatus, GeneratedScript, WorkflowId } from './types/workflow-types';
export type { ScriptGenerationOutput, StoryboardGenerationOutput, CompositionGenerationOutput, RenderPlanningOutput, RenderExecutionOutput } from './types/node-types';
