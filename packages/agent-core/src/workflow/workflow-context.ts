import type { UserInput } from '../types/workflow-types';
import type { ScriptGenerationOutput, StoryboardGenerationOutput, CompositionGenerationOutput, RenderPlanningOutput, RenderExecutionOutput } from '../types/node-types';

/**
 * Typed context passed through all workflow nodes.
 * Each stage writes its output to the context so downstream nodes
 * can read it without tight coupling.
 */
export class WorkflowContext {
  /** Unique ID for this workflow execution. */
  readonly workflowId: string;

  /**
   * Correlation ID that ties together all operations (workflow, jobs, renders)
   * originating from a single user request. Supplied by the caller or generated
   * at the request boundary. Remains constant across retries and parallel workflows.
   */
  readonly correlationId: string;

  readonly userInput: UserInput;

  /** Output from ScriptGenerationNode. */
  scriptOutput: ScriptGenerationOutput | null = null;

  /** Output from StoryboardGenerationNode. */
  storyboardOutput: StoryboardGenerationOutput | null = null;

  /** Output from CompositionGenerationNode. */
  compositionOutput: CompositionGenerationOutput | null = null;

  /** Output from RenderPlanningNode. */
  renderPlanOutput: RenderPlanningOutput | null = null;

  /** Output from RenderExecutionNode. */
  renderOutput: RenderExecutionOutput | null = null;

  /** Arbitrary key-value store for node-specific data. */
  private store = new Map<string, unknown>();

  constructor(workflowId: string, userInput: UserInput, correlationId?: string) {
    this.workflowId = workflowId;
    this.correlationId = correlationId ?? workflowId;
    this.userInput = userInput;
  }

  set(key: string, value: unknown): void {
    this.store.set(key, value);
    // Mirror to typed properties for backward compatibility
    switch (key) {
      case 'scriptOutput': this.scriptOutput = value as ScriptGenerationOutput; break;
      case 'storyboardOutput': this.storyboardOutput = value as StoryboardGenerationOutput; break;
      case 'compositionOutput': this.compositionOutput = value as CompositionGenerationOutput; break;
      case 'renderPlanOutput': this.renderPlanOutput = value as RenderPlanningOutput; break;
      case 'renderOutput': this.renderOutput = value as RenderExecutionOutput; break;
    }
  }

  get<T>(key: string): T | undefined {
    // Check typed properties first, then store
    switch (key) {
      case 'userInput': return this.userInput as unknown as T;
      case 'scriptOutput': return this.scriptOutput as unknown as T;
      case 'storyboardOutput': return this.storyboardOutput as unknown as T;
      case 'compositionOutput': return this.compositionOutput as unknown as T;
      case 'renderPlanOutput': return this.renderPlanOutput as unknown as T;
      case 'renderOutput': return this.renderOutput as unknown as T;
      default: return this.store.get(key) as T | undefined;
    }
  }

  /** Returns a snapshot of the context for serialization. */
  snapshot(): Record<string, unknown> {
    return {
      workflowId: this.workflowId,
      correlationId: this.correlationId,
      userInput: this.userInput,
      scriptOutput: this.scriptOutput,
      storyboardOutput: this.storyboardOutput,
      compositionOutput: this.compositionOutput,
      renderPlanOutput: this.renderPlanOutput,
      renderOutput: this.renderOutput,
      store: Object.fromEntries(this.store),
    };
  }
}
