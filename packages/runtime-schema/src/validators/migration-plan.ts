import type { MigrationPlan } from '../contracts/migration-plan';
import { fail, ok, type ValidationResult } from './validation-result';
import { isSchemaId } from './schema-version';
import { isSchemaVersion } from './schema-version';

/**
 * Validates a MigrationPlan contract.
 *
 * Rules:
 *  - sourceId must be a valid SchemaId
 *  - targetId must be a valid SchemaId
 *  - sourceVersion must be a valid SchemaVersion
 *  - targetVersion must be a valid SchemaVersion
 *  - steps must be an array
 *  - each step must have a non-empty description
 */
export function validateMigrationPlan(plan: MigrationPlan): ValidationResult {
  const errors: string[] = [];

  if (!isSchemaId(plan.sourceId)) {
    errors.push('sourceId must be a valid SchemaId (non-empty with "sc_" prefix)');
  }
  if (!isSchemaId(plan.targetId)) {
    errors.push('targetId must be a valid SchemaId (non-empty with "sc_" prefix)');
  }
  if (!isSchemaVersion(plan.sourceVersion)) {
    errors.push('sourceVersion must be a valid SchemaVersion (e.g. v1.0.0)');
  }
  if (!isSchemaVersion(plan.targetVersion)) {
    errors.push('targetVersion must be a valid SchemaVersion (e.g. v1.0.0)');
  }

  if (!Array.isArray(plan.steps)) {
    errors.push('steps must be an array');
  } else {
    for (let i = 0; i < plan.steps.length; i++) {
      const step = plan.steps[i];
      if (!step || typeof step.description !== 'string' || step.description.length === 0) {
        errors.push(`steps[${i}].description must be a non-empty string`);
      }
    }
  }

  if (typeof plan.breaking !== 'boolean') {
    errors.push('breaking must be a boolean');
  }

  if (typeof plan.reversible !== 'boolean') {
    errors.push('reversible must be a boolean');
  }

  return errors.length === 0 ? ok() : fail(errors);
}

/**
 * Returns true if the migration plan is forward-only
 * (breaking and non-reversible).
 */
export function isMigrationPathForwardOnly(plan: MigrationPlan): boolean {
  return plan.breaking && !plan.reversible;
}
