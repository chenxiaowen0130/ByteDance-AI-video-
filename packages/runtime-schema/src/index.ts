// ── Branded Types ─────────────────────────────────────────────
export type { SchemaId, SchemaVersion, SchemaVersionParts } from './contracts/schema-id';

// ── Contracts ────────────────────────────────────────────────
export type { RuntimeSchema } from './contracts/runtime-schema';
export type { MigrationPlan, MigrationStep, MigrationResult } from './contracts/migration-plan';

// ── Validation Result ────────────────────────────────────────
export type { ValidationResult } from './validators/validation-result';
export { ok, fail } from './validators/validation-result';

// ── Schema identifiers ───────────────────────────────────────
export {
  createSchemaId,
  createSchemaVersion,
  isSchemaId,
  isSchemaVersion,
  parseSchemaVersion,
  compareSchemaVersions,
  validateSchemaVersion,
  bumpSchemaVersion,
  isVersionGte,
} from './validators/schema-version';

// ── Validators ───────────────────────────────────────────────
export { validateRuntimeSchema } from './validators/runtime-schema';
export { validateMigrationPlan, isMigrationPathForwardOnly } from './validators/migration-plan';
export { canMigrate } from './validators/can-migrate';

// ── Registry ─────────────────────────────────────────────────
export { createSchemaRegistry, type SchemaRegistry } from './registry/schema-registry';
