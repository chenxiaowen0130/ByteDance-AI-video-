import type { SchemaId, SchemaVersion } from './schema-id';

/**
 * RuntimeSchema — immutable contract describing a versioned data contract
 * that is consumed or produced at runtime.
 *
 * A schema registry stores these and can resolve compatibility between
 * producers and consumers.
 */
export interface RuntimeSchema {
  /** Stable identifier for this schema. */
  readonly id: SchemaId;

  /** Current version of this schema. */
  readonly version: SchemaVersion;

  /**
   * Kind discriminator — e.g. 'protocol', 'event', 'command', 'config'.
   * Used to group schemas by domain.
   */
  readonly kind: string;

  /**
   * Optional set of schema versions this version is compatible with.
   * When absent, only exact-version matches are valid.
   * When present, any version in the set is considered compatible.
   */
  readonly compatibleWith?: readonly SchemaVersion[];

  /** Optional human-readable description. */
  readonly description?: string;
}
