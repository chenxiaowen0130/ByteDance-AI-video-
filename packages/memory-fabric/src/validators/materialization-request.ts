import type { MaterializationRequest } from '../contracts/materialization-request';
import { fail, ok, type ValidationResult } from './validation-result';
import { SOURCE_KINDS } from '../contracts/refs';

export function validateMaterializationRequest(request: MaterializationRequest): ValidationResult {
  const errors: string[] = [];

  if (typeof request.targetKey !== 'string' || request.targetKey.length === 0) {
    errors.push('targetKey must be a non-empty string');
  }

  if (request.acceptableSources !== undefined) {
    if (!Array.isArray(request.acceptableSources)) {
      errors.push('acceptableSources must be an array of SourceKinds when present');
    } else if (request.acceptableSources.length === 0) {
      errors.push('acceptableSources must not be empty when present');
    } else {
      for (let i = 0; i < request.acceptableSources.length; i++) {
        if (!SOURCE_KINDS.includes(request.acceptableSources[i] as typeof SOURCE_KINDS[number])) {
          errors.push(`acceptableSources[${i}] "${String(request.acceptableSources[i])}" is not a valid SourceKind`);
        }
      }
    }
  }

  if (request.consistency !== undefined) {
    const valid = ['strong', 'eventual', 'read-your-writes'];
    if (!valid.includes(request.consistency)) {
      errors.push(`consistency "${request.consistency}" must be one of: ${valid.join(', ')}`);
    }
  }

  if (request.freshnessMs !== undefined && (typeof request.freshnessMs !== 'number' || request.freshnessMs < 0)) {
    errors.push('freshnessMs must be a non-negative number when present');
  }

  if (request.tenantKey !== undefined && (typeof request.tenantKey !== 'string' || request.tenantKey.length === 0)) {
    errors.push('tenantKey must be a non-empty string when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
