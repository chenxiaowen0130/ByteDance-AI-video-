import type { ResourceAffinity } from '../contracts/resource-affinity';
import { fail, ok, type ValidationResult } from './validation-result';
import { RESOURCE_KINDS, AFFINITY_STRENGTHS } from '../contracts/resource-affinity';

export function validateResourceAffinity(affinity: ResourceAffinity): ValidationResult {
  const errors: string[] = [];

  if (!RESOURCE_KINDS.includes(affinity.resourceKind as typeof RESOURCE_KINDS[number])) {
    errors.push(`resourceKind "${String(affinity.resourceKind)}" must be one of: ${RESOURCE_KINDS.join(', ')}`);
  }

  if (!AFFINITY_STRENGTHS.includes(affinity.strength as typeof AFFINITY_STRENGTHS[number])) {
    errors.push(`strength "${String(affinity.strength)}" must be one of: ${AFFINITY_STRENGTHS.join(', ')}`);
  }

  if (affinity.tags !== undefined) {
    if (!Array.isArray(affinity.tags)) {
      errors.push('tags must be an array when present');
    } else {
      for (let i = 0; i < affinity.tags.length; i++) {
        if (typeof affinity.tags[i] !== 'string' || affinity.tags[i]!.length === 0) {
          errors.push(`tags[${i}] must be a non-empty string`);
        }
      }
    }
  }

  return errors.length === 0 ? ok() : fail(errors);
}
