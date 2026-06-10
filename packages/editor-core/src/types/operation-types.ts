import { z } from 'zod';
import type { CompositionNode, SceneComposition } from 'shared';

// ── Edit Operation Discriminated Union ───────────────────────

export const OperationTypeSchema = z.enum([
  'moveNode',
  'trimClip',
  'splitClip',
  'deleteNode',
  'duplicateNode',
  'replaceAsset',
  'updateText',
  'updateEffect',
  'reorderLayer',
  'addNode',
]);
export type OperationType = z.infer<typeof OperationTypeSchema>;

// ── Payloads ─────────────────────────────────────────────────

export interface MoveNodePayload {
  nodeId: string;
  newParentId: string | null;
  newIndex: number;
  newStartFrame?: number;
}

export interface TrimClipPayload {
  nodeId: string;
  newStartFrame: number;
  newDuration: number;
}

export interface SplitClipPayload {
  nodeId: string;
  splitFrame: number;
}

export interface DeleteNodePayload {
  nodeId: string;
}

export interface DuplicateNodePayload {
  nodeId: string;
}

export interface ReplaceAssetPayload {
  nodeId: string;
  assetUrl: string;
}

export interface UpdateTextPayload {
  nodeId: string;
  text: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
}

export interface UpdateEffectPayload {
  effectNodeId: string;
  effectConfig: Record<string, unknown>;
}

export interface ReorderLayerPayload {
  nodeId: string;
  newZIndex: number;
  newRenderLayer?: string;
}

export interface AddNodePayload {
  node: CompositionNode;
  parentId: string;
  index: number;
}

// ── Edit Operation ───────────────────────────────────────────

export type EditOperation =
  | { type: 'moveNode'; payload: MoveNodePayload }
  | { type: 'trimClip'; payload: TrimClipPayload }
  | { type: 'splitClip'; payload: SplitClipPayload }
  | { type: 'deleteNode'; payload: DeleteNodePayload }
  | { type: 'duplicateNode'; payload: DuplicateNodePayload }
  | { type: 'replaceAsset'; payload: ReplaceAssetPayload }
  | { type: 'updateText'; payload: UpdateTextPayload }
  | { type: 'updateEffect'; payload: UpdateEffectPayload }
  | { type: 'reorderLayer'; payload: ReorderLayerPayload }
  | { type: 'addNode'; payload: AddNodePayload };

// ── Operation Result ─────────────────────────────────────────

export type OperationStatus = 'applied' | 'noop' | 'error';

export interface ApplyOperationResult {
  /** The resulting composition (original if status is 'error'). */
  composition: SceneComposition;
  /** IDs of nodes that were modified. */
  changedNodeIds: string[];
  /** Frame range affected by this operation. */
  affectedFrameRange: { start: number; end: number } | null;
  /** Whether the render cache should be invalidated. */
  needsCacheInvalidation: boolean;
  /** Operation outcome: applied, noop (precondition not met), or error. */
  status: OperationStatus;
  /** Error message when status is 'error'. */
  error?: string;
}
