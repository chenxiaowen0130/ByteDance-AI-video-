import type { Checkpoint } from '../contracts/checkpoint';
import { fail, ok, type ValidationResult } from './validation-result';
import { isLifecycleState } from './lifecycle-state';

export function validateCheckpoint(checkpoint: Checkpoint): ValidationResult {
  const errors: string[] = [];

  if (typeof checkpoint.checkpointId !== 'string' || checkpoint.checkpointId.length === 0) {
    errors.push('checkpointId must be a non-empty string');
  }

  if (!isLifecycleState(checkpoint.state)) {
    errors.push(`state "${String(checkpoint.state)}" is not a valid LifecycleState`);
  }

  if (typeof checkpoint.sequence !== 'number' || !Number.isInteger(checkpoint.sequence) || checkpoint.sequence < 0) {
    errors.push('sequence must be a non-negative integer');
  }

  if (checkpoint.schemaVersion !== undefined && (typeof checkpoint.schemaVersion !== 'string' || checkpoint.schemaVersion.length === 0)) {
    errors.push('schemaVersion must be a non-empty string when present');
  }

  if (checkpoint.causalKey !== undefined && (typeof checkpoint.causalKey !== 'string' || checkpoint.causalKey.length === 0)) {
    errors.push('causalKey must be a non-empty string when present');
  }

  if (checkpoint.replayToken !== undefined && (typeof checkpoint.replayToken !== 'string' || checkpoint.replayToken.length === 0)) {
    errors.push('replayToken must be a non-empty string when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
