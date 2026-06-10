import type { SchemaId, SchemaVersion, SchemaVersionParts } from '../contracts/schema-id';
import { fail, ok, type ValidationResult } from './validation-result';

// ── Factory functions ────────────────────────────────────────

const SCHEMA_ID_PREFIX = 'sc_';

/**
 * Creates a SchemaId from a non-empty string value.
 * Throws if the value is empty.
 */
export function createSchemaId(value: string): SchemaId {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('SchemaId value must be a non-empty string');
  }
  return `${SCHEMA_ID_PREFIX}${value}` as SchemaId;
}

/**
 * Type guard for SchemaId.
 */
export function isSchemaId(value: unknown): value is SchemaId {
  return typeof value === 'string' && value.startsWith(SCHEMA_ID_PREFIX) && value.length > SCHEMA_ID_PREFIX.length;
}

// ── SchemaVersion ────────────────────────────────────────────

const VERSION_REGEX = /^v(\d+)\.(\d+)\.(\d+)$/;

/**
 * Creates a SchemaVersion from a string like "v1.0.0".
 * Throws if the value does not match the version format.
 */
export function createSchemaVersion(value: string): SchemaVersion {
  if (!VERSION_REGEX.test(value)) {
    throw new Error(`SchemaVersion must match pattern v<major>.<minor>.<patch>, got: "${value}"`);
  }
  return value as SchemaVersion;
}

/**
 * Type guard for SchemaVersion.
 */
export function isSchemaVersion(value: unknown): value is SchemaVersion {
  return typeof value === 'string' && VERSION_REGEX.test(value);
}

/**
 * Parses a SchemaVersion into its numeric components.
 * Returns null if the version string is not valid.
 */
export function parseSchemaVersion(version: SchemaVersion): SchemaVersionParts | null {
  const match = version.match(VERSION_REGEX);
  if (!match) return null;
  const major = parseInt(match[1]!, 10);
  const minor = parseInt(match[2]!, 10);
  const patch = parseInt(match[3]!, 10);
  return { major, minor, patch };
}

/**
 * Compares two SchemaVersions.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b.
 * Throws if either version is invalid (non-standard format).
 */
export function compareSchemaVersions(a: SchemaVersion, b: SchemaVersion): -1 | 0 | 1 {
  const partsA = parseSchemaVersion(a);
  const partsB = parseSchemaVersion(b);

  if (!partsA || !partsB) {
    throw new Error(`Cannot compare invalid SchemaVersions: "${a}" vs "${b}"`);
  }

  if (partsA.major !== partsB.major) {
    return partsA.major < partsB.major ? -1 : 1;
  }
  if (partsA.minor !== partsB.minor) {
    return partsA.minor < partsB.minor ? -1 : 1;
  }
  if (partsA.patch !== partsB.patch) {
    return partsA.patch < partsB.patch ? -1 : 1;
  }
  return 0;
}

/**
 * Validates a SchemaVersion string.
 */
export function validateSchemaVersion(value: unknown): ValidationResult {
  if (!isSchemaVersion(value)) {
    return fail(['SchemaVersion must match pattern v<major>.<minor>.<patch> (e.g. v1.0.0)']);
  }
  return ok();
}

/**
 * Bumps a SchemaVersion at the specified level.
 *
 * - 'major': v1.2.3 → v2.0.0
 * - 'minor': v1.2.3 → v1.3.0
 * - 'patch': v1.2.3 → v1.2.4
 *
 * Throws if the version is not a valid SchemaVersion.
 */
export function bumpSchemaVersion(version: SchemaVersion, level: 'major' | 'minor' | 'patch'): SchemaVersion {
  const parts = parseSchemaVersion(version);
  if (!parts) {
    throw new Error(`Cannot bump invalid SchemaVersion: "${version}"`);
  }

  switch (level) {
    case 'major':
      return createSchemaVersion(`v${parts.major + 1}.0.0`);
    case 'minor':
      return createSchemaVersion(`v${parts.major}.${parts.minor + 1}.0`);
    case 'patch':
      return createSchemaVersion(`v${parts.major}.${parts.minor}.${parts.patch + 1}`);
  }
}

/**
 * Returns true if `a` is greater than or equal to `b`.
 * Convenience wrapper around compareSchemaVersions.
 */
export function isVersionGte(a: SchemaVersion, b: SchemaVersion): boolean {
  return compareSchemaVersions(a, b) >= 0;
}
