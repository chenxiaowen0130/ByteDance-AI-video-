import type { PlacementIntent } from '../contracts/placement-intent';
import { fail, ok, type ValidationResult } from './validation-result';
import { isExecutionDomain } from './execution-domain';
import { validateResourceAffinity } from './resource-affinity';

export function validatePlacementIntent(intent: PlacementIntent): ValidationResult {
  const errors: string[] = [];

  if (!isExecutionDomain(intent.targetDomain)) {
    errors.push('targetDomain must be a valid ExecutionDomain (non-empty with "ed_" prefix)');
  }

  if (intent.resourceAffinity !== undefined) {
    const raResult = validateResourceAffinity(intent.resourceAffinity);
    if (!raResult.ok) errors.push(...raResult.errors);
  }

  if (intent.localityPreference !== undefined && (typeof intent.localityPreference !== 'string' || intent.localityPreference.length === 0)) {
    errors.push('localityPreference must be a non-empty string when present');
  }

  if (intent.isolationTag !== undefined && (typeof intent.isolationTag !== 'string' || intent.isolationTag.length === 0)) {
    errors.push('isolationTag must be a non-empty string when present');
  }

  if (intent.priority !== undefined && (typeof intent.priority !== 'number' || !Number.isInteger(intent.priority) || intent.priority < 0)) {
    errors.push('priority must be a non-negative integer when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
