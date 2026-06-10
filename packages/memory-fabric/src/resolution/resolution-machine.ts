import type { ResolutionPolicy } from '../contracts/resolution-policy';
import type { SourceKind } from '../contracts/refs';
import type {
  ResolutionState,
  ResolutionAttempt,
  ResolutionAttemptStatus,
  ResolutionTrace,
} from './resolution-state';
import type { ValidationResult } from '../validators/validation-result';
import { ok, fail } from '../validators/validation-result';
import { SOURCE_KINDS } from '../contracts/refs';

// ═══════════════════════════════════════════════════════════════
// Factory
// ═══════════════════════════════════════════════════════════════

/**
 * Creates a new, empty ResolutionTrace in 'pending' state.
 */
export function createResolutionTrace(_policy: ResolutionPolicy): ResolutionTrace {
  return {
    state: 'pending',
    attempts: [],
  };
}

// ═══════════════════════════════════════════════════════════════
// Source iteration
// ═══════════════════════════════════════════════════════════════

/**
 * Returns the next source kind to try, or undefined if resolution
 * is complete or all sources have been attempted.
 *
 * Sources are returned in the order defined by the policy's
 * `sourcePreference`. No source is returned more than once.
 */
export function getNextResolutionSource(
  policy: ResolutionPolicy,
  trace: ResolutionTrace,
): SourceKind | undefined {
  // Terminal states — no more sources
  if (trace.state === 'resolved' || trace.state === 'exhausted' || trace.state === 'failed') {
    return undefined;
  }

  const attempted = new Set(trace.attempts.map((a) => a.source));

  for (const source of policy.sourcePreference) {
    if (!attempted.has(source)) {
      return source;
    }
  }

  // All sources attempted
  return undefined;
}

// ═══════════════════════════════════════════════════════════════
// Attempt recording (immutable)
// ═══════════════════════════════════════════════════════════════

/**
 * Records a resolution attempt and returns a NEW ResolutionTrace.
 * The original trace is immutable and never modified.
 *
 * State transitions:
 *
 *   hit:
 *     → 'resolved' (always)
 *
 *   miss:
 *     + fallback allowed → next source (stays 'resolving')
 *     + fallback blocked  → 'exhausted'
 *
 *   stale:
 *     + stale allowed     → 'resolved'
 *     + stale not allowed → next source (stays 'resolving')
 *
 *   failed:
 *     + fallback allowed  → next source (stays 'resolving')
 *     + fallback blocked  → 'failed'
 *
 *   skipped:
 *     → next source (stays 'resolving')
 *
 * If no more sources remain after this attempt and the chain
 * hasn't resolved, the state becomes 'exhausted'.
 *
 * Throws if the same source has already been attempted.
 */
export function recordResolutionAttempt(
  policy: ResolutionPolicy,
  trace: ResolutionTrace,
  attempt: ResolutionAttempt,
): ResolutionTrace {
  // Guard: no duplicate sources
  const alreadyAttempted = trace.attempts.some((a) => a.source === attempt.source);
  if (alreadyAttempted) {
    throw new Error(`Source "${attempt.source}" has already been attempted in this resolution trace`);
  }

  const newAttempts = [...trace.attempts, attempt];
  let newState: ResolutionState = 'resolving';
  let resolvedSource: SourceKind | undefined;

  switch (attempt.status) {
    case 'hit':
      newState = 'resolved';
      resolvedSource = attempt.source;
      break;

    case 'stale':
      if (policy.allowStale) {
        newState = 'resolved';
        resolvedSource = attempt.source;
      }
      // else: stays 'resolving', continue to next source
      break;

    case 'miss':
      if (!policy.allowFallback) {
        newState = 'exhausted';
      }
      // else: stays 'resolving', continue to next source
      break;

    case 'failed':
      if (!policy.allowFallback) {
        newState = 'failed';
      }
      // else: stays 'resolving', continue to next source
      break;

    case 'skipped':
    case 'pending':
      // Stay 'resolving', continue to next source
      break;
  }

  // If not yet resolved/failed/exhausted, check if more sources remain
  if (newState === 'resolving') {
    const next = getNextResolutionSource(policy, {
      state: 'resolving',
      attempts: newAttempts,
    });

    if (!next) {
      newState = 'exhausted';
    }
  }

  return {
    state: newState,
    attempts: newAttempts,
    resolvedSource,
  };
}

// ═══════════════════════════════════════════════════════════════
// Completion check
// ═══════════════════════════════════════════════════════════════

/**
 * Returns true if the resolution trace is in a terminal state.
 * Terminal states: 'resolved', 'exhausted', 'failed'.
 */
export function isResolutionComplete(trace: ResolutionTrace): boolean {
  return trace.state === 'resolved' || trace.state === 'exhausted' || trace.state === 'failed';
}

// ═══════════════════════════════════════════════════════════════
// Validation
// ═══════════════════════════════════════════════════════════════

/**
 * Validates a ResolutionTrace for internal consistency.
 */
export function validateResolutionTrace(trace: ResolutionTrace): ValidationResult {
  const errors: string[] = [];

  // Valid state
  const validStates: ResolutionState[] = ['pending', 'resolving', 'resolved', 'exhausted', 'failed'];
  if (!validStates.includes(trace.state)) {
    errors.push(`Invalid state: "${String(trace.state)}"`);
  }

  // No duplicate sources
  const seen = new Set<SourceKind>();
  for (const a of trace.attempts) {
    if (seen.has(a.source)) {
      errors.push(`Duplicate source in attempts: "${a.source}"`);
    }
    seen.add(a.source);

    // Valid source kind
    if (!SOURCE_KINDS.includes(a.source as typeof SOURCE_KINDS[number])) {
      errors.push(`Invalid source kind: "${String(a.source)}"`);
    }

    // Valid attempt status
    const validStatuses: ResolutionAttemptStatus[] = ['pending', 'hit', 'miss', 'stale', 'failed', 'skipped'];
    if (!validStatuses.includes(a.status)) {
      errors.push(`Invalid attempt status: "${String(a.status)}" for source "${a.source}"`);
    }
  }

  // Resolved state must have resolvedSource
  if (trace.state === 'resolved' && !trace.resolvedSource) {
    errors.push('State is "resolved" but resolvedSource is not set');
  }

  // Non-resolved states must NOT have resolvedSource
  if (trace.state !== 'resolved' && trace.resolvedSource) {
    errors.push(`State is "${trace.state}" but resolvedSource is set to "${trace.resolvedSource}"`);
  }

  return errors.length === 0 ? ok() : fail(errors);
}
