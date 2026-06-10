import type { FreezeRequest, ThawRequest } from '../contracts/freeze-thaw';
import { CHECKPOINT_MODES } from '../contracts/freeze-thaw';
import { fail, ok, type ValidationResult } from './validation-result';

export function validateFreezeRequest(request: FreezeRequest): ValidationResult {
  const errors: string[] = [];

  if (typeof request.targetId !== 'string' || request.targetId.length === 0) {
    errors.push('targetId must be a non-empty string');
  }

  if (typeof request.reason !== 'string' || request.reason.length === 0) {
    errors.push('reason must be a non-empty string');
  }

  if (!CHECKPOINT_MODES.includes(request.checkpointMode as typeof CHECKPOINT_MODES[number])) {
    errors.push(`checkpointMode "${String(request.checkpointMode)}" must be one of: ${CHECKPOINT_MODES.join(', ')}`);
  }

  return errors.length === 0 ? ok() : fail(errors);
}

export function validateThawRequest(request: ThawRequest): ValidationResult {
  const errors: string[] = [];

  if (typeof request.targetId !== 'string' || request.targetId.length === 0) {
    errors.push('targetId must be a non-empty string');
  }

  if (request.sourceCheckpointId !== undefined && (typeof request.sourceCheckpointId !== 'string' || request.sourceCheckpointId.length === 0)) {
    errors.push('sourceCheckpointId must be a non-empty string when present');
  }

  if (request.desiredState !== undefined) {
    const valid = ['running', 'recovering'];
    if (!valid.includes(request.desiredState)) {
      errors.push(`desiredState "${request.desiredState}" must be one of: ${valid.join(', ')}`);
    }
  }

  return errors.length === 0 ? ok() : fail(errors);
}
