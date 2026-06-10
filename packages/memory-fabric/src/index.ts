export type { SnapshotRef, ReplayRef, CacheRef, SourceRef, SourceKind } from './contracts/refs';
export { SOURCE_KINDS } from './contracts/refs';
export type { MaterializationRequest } from './contracts/materialization-request';
export type { MaterializationResult, MaterializationStatus } from './contracts/materialization-result';
export type { ResolutionPolicy } from './contracts/resolution-policy';
export { RESOLUTION_POLICY_DEFAULT } from './contracts/resolution-policy';

export type { ValidationResult } from './validators/validation-result';
export { ok, fail } from './validators/validation-result';

export { createSnapshotRef, createReplayRef, createCacheRef, createSourceRef, isSnapshotRef, isReplayRef, isCacheRef, isSourceRef } from './validators/refs';
export { validateMaterializationRequest } from './validators/materialization-request';
export { validateMaterializationResult } from './validators/materialization-result';
export { resolveSourcePreference, canFallback, defaultSourcePreference } from './resolution/resolve-policy';
export { isMaterializationHit, isMaterializationFailure, isMaterializationStale } from './resolution/result-classifiers';

// ── Resolution state machine ─────────────────────────────────
export type { ResolutionState, ResolutionAttemptStatus, ResolutionAttempt, ResolutionTrace } from './resolution/resolution-state';
export { createResolutionTrace, getNextResolutionSource, recordResolutionAttempt, isResolutionComplete, validateResolutionTrace } from './resolution/resolution-machine';

// ── Cache store protocol ─────────────────────────────────────
export type { CacheLookupStatus, CacheLookupResult } from './cache/cache-result';
export { isCacheLookupHit, isCacheLookupMiss, isCacheLookupStale } from './cache/cache-result';
export type { CacheEntry, CacheEntryMetadata } from './cache/cache-entry';
export type { CacheStore } from './cache/cache-store';
export { toMaterializationResult } from './cache/cache-converters';

// ── Snapshot history protocol ────────────────────────────────
export type { HistoryEntry } from './history/history-entry';
export type { HistoryState } from './history/history-state';
export type { HistoryPolicy } from './history/history-policy';
export { HISTORY_POLICY_DEFAULT } from './history/history-policy';
export { createHistoryState, pushHistoryEntry, undoHistory, redoHistory, getCurrentHistoryEntry, canUndoHistory, canRedoHistory, historySize, validateHistoryState } from './history/history-operations';
