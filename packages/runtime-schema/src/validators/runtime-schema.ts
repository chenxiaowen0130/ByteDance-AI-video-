import type { RuntimeSchema } from '../contracts/runtime-schema';
import { fail, ok, type ValidationResult } from './validation-result';
import { isSchemaId } from './schema-version';
import { validateSchemaVersion } from './schema-version';

/**
 * Validates a RuntimeSchema contract.
 *
 * Rules:
 *  - id must be a valid SchemaId
 *  - version must be a valid SchemaVersion
 *  - kind must be a non-empty string
 *  - compatibleWith, if present, must be an array of valid SchemaVersions
 *  - description, if present, must be a non-empty string
 */
export function validateRuntimeSchema(schema: RuntimeSchema): ValidationResult {
  const errors: string[] = [];

  if (!isSchemaId(schema.id)) {
    errors.push('id must be a valid SchemaId (non-empty with "sc_" prefix)');
  }

  const vResult = validateSchemaVersion(schema.version);
  if (!vResult.ok) {
    errors.push(...vResult.errors);
  }

  if (typeof schema.kind !== 'string' || schema.kind.length === 0) {
    errors.push('kind must be a non-empty string');
  }

  if (schema.compatibleWith !== undefined) {
    if (!Array.isArray(schema.compatibleWith)) {
      errors.push('compatibleWith must be an array of SchemaVersions when present');
    } else {
      for (let i = 0; i < schema.compatibleWith.length; i++) {
        const cvResult = validateSchemaVersion(schema.compatibleWith[i]);
        if (!cvResult.ok) {
          errors.push(`compatibleWith[${i}]: ${cvResult.errors.join(', ')}`);
        }
      }
    }
  }

  if (schema.description !== undefined && (typeof schema.description !== 'string' || schema.description.length === 0)) {
    errors.push('description must be a non-empty string when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
