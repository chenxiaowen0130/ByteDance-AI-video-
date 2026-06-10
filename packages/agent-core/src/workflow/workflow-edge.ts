import { z } from 'zod';

/**
 * Edge connecting two workflow nodes.
 *
 * Edge types:
 *  - default:   executes target after source completes
 *  - conditional: executes target only if condition(output) returns true
 *  - retry:     re-executes target on failure (with backoff)
 */
export const EdgeTypeSchema = z.enum(['default', 'conditional', 'retry']);
export type EdgeType = z.infer<typeof EdgeTypeSchema>;

export interface WorkflowEdge {
  readonly id: string;
  /** Source node id. */
  readonly from: string;
  /** Target node id. */
  readonly to: string;
  readonly type: EdgeType;
  /**
   * For conditional edges: predicate evaluated against the source node's output.
   * Only executes the target if the predicate returns true.
   */
  condition?: (output: unknown) => boolean;
  /** For retry edges: max retry attempts. */
  maxRetries?: number;
  /** For retry edges: delay between retries in ms (exponential backoff base). */
  retryDelayMs?: number;
}
