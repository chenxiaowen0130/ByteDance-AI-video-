import type { MaterializationResult } from '../contracts/materialization-result';
import { fail, ok, type ValidationResult } from './validation-result';
import { SOURCE_KINDS } from '../contracts/refs';
import { isSnapshotRef, isReplayRef, isCacheRef, isSourceRef } from './refs';

export function validateMaterializationResult(result: MaterializationResult): ValidationResult {
  const errors: string[] = [];

  const validStatuses = ['hit', 'miss', 'stale', 'failed'];
  if (!validStatuses.includes(result.status)) {
    errors.push(`status "${result.status}" must be one of: ${validStatuses.join(', ')}`);
  }

  if (!SOURCE_KINDS.includes(result.resolvedSourceKind as typeof SOURCE_KINDS[number])) {
    errors.push(`resolvedSourceKind "${String(result.resolvedSourceKind)}" is not a valid SourceKind`);
  }

  // Ref must match the resolved source kind
  switch (result.resolvedSourceKind) {
    case 'snapshot':
      if (!isSnapshotRef(result.ref)) errors.push('ref must be a SnapshotRef when resolvedSourceKind is "snapshot"');
      break;
    case 'replay':
      if (!isReplayRef(result.ref)) errors.push('ref must be a ReplayRef when resolvedSourceKind is "replay"');
      break;
    case 'cache':
      if (!isCacheRef(result.ref)) errors.push('ref must be a CacheRef when resolvedSourceKind is "cache"');
      break;
    case 'source':
      if (!isSourceRef(result.ref)) errors.push('ref must be a SourceRef when resolvedSourceKind is "source"');
      break;
  }

  if (result.diagnostics !== undefined && (typeof result.diagnostics !== 'string' || result.diagnostics.length === 0)) {
    errors.push('diagnostics must be a non-empty string when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
