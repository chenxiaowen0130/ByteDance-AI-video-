// ═══════════════════════════════════════════════════════════════
// editor-core — Headless Timeline Editing Engine v1
// ═══════════════════════════════════════════════════════════════

export { TimelineEngine } from './timeline/timeline-engine';
export { createTimelineState, updateTimelineState } from './timeline/timeline-state';
export type { TimelineState } from './timeline/timeline-state';
export { TimelinePlayhead } from './timeline/timeline-playhead';

export { UndoRedoHistory } from './history/undo-redo';
export { SnapshotHistory } from './history/snapshot-history';

export { applyEditOperation, applyEditTransaction } from './editing/edit-operation';
export { applyOperationToTimeline, applyTransactionToTimeline } from './editing/edit-transaction';
export { validateOperation, validateOperations } from './editing/edit-validator';
export type { ValidationError } from './editing/edit-validator';

export type {
  EditOperation,
  ApplyOperationResult,
  OperationType,
  MoveNodePayload,
  TrimClipPayload,
  SplitClipPayload,
  DeleteNodePayload,
  DuplicateNodePayload,
  ReplaceAssetPayload,
  UpdateTextPayload,
  UpdateEffectPayload,
  ReorderLayerPayload,
  AddNodePayload,
} from './types/operation-types';
export { OperationTypeSchema } from './types/operation-types';

export type {
  PlayheadState,
  SelectionState,
  ViewportState,
  SnapGuide,
  TrackVisibility,
  SelectionType,
} from './types/timeline-types';
export {
  PlayheadStateSchema,
  SelectionStateSchema,
  ViewportStateSchema,
} from './types/timeline-types';

export { diffCompositions } from './diff/composition-diff';
export { computeRenderDiff, diffToPartialRenderConfig } from './diff/render-diff';
export type { CompositionDiffResult } from './diff/composition-diff';

export { PartialRenderRuntime } from './runtime/partial-render-runtime';
export { PreviewRuntime } from './runtime/preview-runtime';
export { SynchronizationRuntime } from './runtime/synchronization-runtime';
export { createEditingSession, editAndSync } from './runtime/editing-runtime';
export type { EditingSession } from './runtime/editing-runtime';

// ── Reconciliation ──────────────────────────────────────────
export { CompositionReconciler } from './reconciliation/composition-reconciler';
export type { NodePatch, PatchSet } from './reconciliation/composition-reconciler';
export { DirtyNodeTracker } from './reconciliation/dirty-node-tracker';
export { IncrementalDiff } from './reconciliation/incremental-diff';
export { RenderInvalidation } from './reconciliation/render-invalidation';

// ── Streaming ───────────────────────────────────────────────
export { CompositionStream } from './streaming/composition-stream';

// ── AI Edit Suggestions ─────────────────────────────────────
export {
  parseEditCommand,
  resolveTarget,
  generateSuggestions,
} from './suggestions';
export type {
  EditAction,
  TargetDescriptor,
  ParsedEditIntent,
  ResolvedTarget,
  EditSuggestion,
  SuggestionResult,
} from './suggestions';

// ── Collaboration (CRDT) ────────────────────────────────────
export { CRDTEngine } from './collaboration';
export type {
  CRDTEngineConfig,
  ClientId,
  LamportClock,
  OperationId,
  CollaborativeOp,
  PeerState,
  SessionInfo,
} from './collaboration';
