/**
 * runtime-schema — Immutable schema contracts and validators.
 *
 * This package defines the foundational types for data contract versioning,
 * schema identity, migration planning, and an in-memory schema registry.
 *
 * NO runtime I/O. NO filesystem. NO DB. NO migration execution.
 * Everything here is deterministic and pure (except the registry, which
 * is a pure in-memory data structure with deterministic operations).
 */

// ── Branded SchemaId ─────────────────────────────────────────

/**
 * SchemaId — a deterministic, non-empty branded string that uniquely
 * identifies a runtime data contract.
 *
 * Format: `sc_<non-empty-string>`
 */
declare const SchemaIdBrand: unique symbol;
export type SchemaId = string & { [SchemaIdBrand]: true };

/**
 * SchemaVersion — a deterministic, comparable version identifier.
 *
 * Format: `v<major>.<minor>.<patch>` where major, minor, patch are
 * non-negative integers.
 *
 * Versions are compared numerically: major, then minor, then patch.
 */
declare const SchemaVersionBrand: unique symbol;
export type SchemaVersion = string & { [SchemaVersionBrand]: true };

/**
 * Parsed components of a SchemaVersion.
 */
export interface SchemaVersionParts {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}
