import type { ShutdownPlan, ShutdownStep } from './shutdown-plan';
import type { ShutdownState, ShutdownTrace, ShutdownStepResult } from './shutdown-state';
import type { ValidationResult } from '../validators/validation-result';
import { ok, fail } from '../validators/validation-result';

// ═══════════════════════════════════════════════════════════════
// Factory
// ═══════════════════════════════════════════════════════════════

/**
 * Creates a new, empty ShutdownTrace in 'idle' state.
 */
export function createShutdownTrace(_plan: ShutdownPlan): ShutdownTrace {
  return { state: 'idle', results: [] };
}

// ═══════════════════════════════════════════════════════════════
// Plan validation
// ═══════════════════════════════════════════════════════════════

/**
 * Validates a ShutdownPlan for structural correctness.
 *
 * Rules:
 *  - steps must be a non-empty array
 *  - all step IDs must be unique
 *  - all dependency references must point to existing step IDs
 *  - no circular dependencies
 */
export function validateShutdownPlan(plan: ShutdownPlan): ValidationResult {
  const errors: string[] = [];

  if (!Array.isArray(plan.steps) || plan.steps.length === 0) {
    return fail(['steps must be a non-empty array']);
  }

  const ids = new Set<string>();
  for (const step of plan.steps) {
    if (typeof step.id !== 'string' || step.id.length === 0) {
      errors.push('all steps must have a non-empty string id');
      continue;
    }
    if (ids.has(step.id)) {
      errors.push(`duplicate step id: "${step.id}"`);
    }
    ids.add(step.id);

    if (typeof step.order !== 'number' || !Number.isInteger(step.order) || step.order < 0) {
      errors.push(`step "${step.id}" must have a non-negative integer order`);
    }

    if (step.dependsOn) {
      for (const depId of step.dependsOn) {
        if (typeof depId !== 'string' || depId.length === 0) {
          errors.push(`step "${step.id}" has an invalid dependency id`);
        }
      }
    }
  }

  // Validate dependency references
  for (const step of plan.steps) {
    if (step.dependsOn) {
      for (const depId of step.dependsOn) {
        if (typeof depId === 'string' && depId.length > 0 && !ids.has(depId)) {
          errors.push(`step "${step.id}" depends on unknown step "${depId}"`);
        }
      }
    }
  }

  // Detect cycles via DFS
  if (errors.length === 0) {
    const cycleError = detectCycle(plan);
    if (cycleError) errors.push(cycleError);
  }

  return errors.length === 0 ? ok() : fail(errors);
}

function detectCycle(plan: ShutdownPlan): string | null {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stepMap = new Map(plan.steps.map((s) => [s.id, s]));

  function visit(id: string): string | null {
    if (visiting.has(id)) return `circular dependency detected involving step "${id}"`;
    if (visited.has(id)) return null;
    visiting.add(id);

    const step = stepMap.get(id);
    if (step?.dependsOn) {
      for (const depId of step.dependsOn) {
        const err = visit(depId);
        if (err) return err;
      }
    }

    visiting.delete(id);
    visited.add(id);
    return null;
  }

  for (const step of plan.steps) {
    const err = visit(step.id);
    if (err) return err;
  }
  return null;
}

// ═══════════════════════════════════════════════════════════════
// Step iteration
// ═══════════════════════════════════════════════════════════════

/**
 * Returns the next step that is eligible to execute, or undefined
 * if all steps have been recorded or shutdown has stopped.
 *
 * Steps are returned in order of `step.order` (ascending), but a
 * step is only eligible if all its dependencies have completed.
 * If no step is immediately eligible (dependencies still running),
 * returns undefined — the caller should wait and retry.
 */
export function getNextShutdownStep(
  plan: ShutdownPlan,
  trace: ShutdownTrace,
): ShutdownStep | undefined {
  if (trace.state === 'completed' || trace.state === 'failed') {
    return undefined;
  }

  const completedIds = new Set(
    trace.results
      .filter((r) => r.state === 'completed' || r.state === 'skipped')
      .map((r) => r.stepId),
  );
  const recordedIds = new Set(trace.results.map((r) => r.stepId));

  // Sort steps by order, then pick the first eligible one
  const sorted = [...plan.steps].sort((a, b) => a.order - b.order);

  for (const step of sorted) {
    // Skip already-recorded steps
    if (recordedIds.has(step.id)) continue;

    // Check dependencies
    if (step.dependsOn) {
      const depsSatisfied = step.dependsOn.every((depId) => completedIds.has(depId));
      if (!depsSatisfied) continue;
    }

    return step;
  }

  return undefined;
}

// ═══════════════════════════════════════════════════════════════
// Result recording (immutable)
// ═══════════════════════════════════════════════════════════════

/**
 * Records a shutdown step result and returns a NEW ShutdownTrace.
 *
 * Throws if the step has already been recorded (duplicate).
 * Throws if the step ID is not in the plan.
 */
export function recordShutdownStepResult(
  plan: ShutdownPlan,
  trace: ShutdownTrace,
  result: ShutdownStepResult,
): ShutdownTrace {
  // Guard: step must exist in plan
  const step = plan.steps.find((s) => s.id === result.stepId);
  if (!step) {
    throw new Error(`Unknown step id: "${result.stepId}"`);
  }

  // Guard: no duplicate recordings
  if (trace.results.some((r) => r.stepId === result.stepId)) {
    throw new Error(`Step "${result.stepId}" has already been recorded`);
  }

  const newResults = [...trace.results, result];

  // Determine new state
  let newState: ShutdownState = 'draining';

  if (result.state === 'failed') {
    if (step.required) {
      newState = 'failed';
    } else if (!plan.continueOnOptionalFailure) {
      newState = 'failed';
    }
    // else: optional failure + continue → stay draining
  }

  // If not yet failed, check if all required steps completed
  if (newState !== 'failed') {
    const allDone = plan.steps.every((s) => {
      const recorded = newResults.find((r) => r.stepId === s.id);
      if (!recorded) return false;
      if (!s.required) return true; // optional steps: any state is fine
      return recorded.state === 'completed' || recorded.state === 'skipped';
    });

    if (allDone) {
      newState = 'completed';
    }
  }

  return { state: newState, results: newResults };
}

// ═══════════════════════════════════════════════════════════════
// Completion checks
// ═══════════════════════════════════════════════════════════════

export function isShutdownComplete(trace: ShutdownTrace): boolean {
  return trace.state === 'completed';
}

export function isShutdownFailed(trace: ShutdownTrace): boolean {
  return trace.state === 'failed';
}

// ═══════════════════════════════════════════════════════════════
// Trace validation
// ═══════════════════════════════════════════════════════════════

export function validateShutdownTrace(
  plan: ShutdownPlan,
  trace: ShutdownTrace,
): ValidationResult {
  const errors: string[] = [];

  const validStates: ShutdownState[] = ['idle', 'draining', 'completed', 'failed'];
  if (!validStates.includes(trace.state)) {
    errors.push(`Invalid state: "${String(trace.state)}"`);
  }

  // No duplicate step recordings
  const seen = new Set<string>();
  for (const r of trace.results) {
    if (seen.has(r.stepId)) {
      errors.push(`Duplicate result for step "${r.stepId}"`);
    }
    seen.add(r.stepId);

    if (!plan.steps.some((s) => s.id === r.stepId)) {
      errors.push(`Result for unknown step "${r.stepId}"`);
    }

    const validStepStates: ShutdownStepResult['state'][] = ['pending', 'running', 'completed', 'failed', 'skipped'];
    if (!validStepStates.includes(r.state)) {
      errors.push(`Invalid step state "${String(r.state)}" for "${r.stepId}"`);
    }
  }

  // State consistency
  if (trace.state === 'completed' || trace.state === 'failed') {
    const allRecorded = plan.steps.every((s) => seen.has(s.id));
    if (!allRecorded) {
      errors.push(`State is "${trace.state}" but not all steps have been recorded`);
    }
  }

  return errors.length === 0 ? ok() : fail(errors);
}
