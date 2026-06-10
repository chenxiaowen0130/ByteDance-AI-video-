import type { SchemaId, SchemaVersion } from './schema-id';

/**
 * A single atomic migration step.
 *
 * Each step describes what needs to happen to move data from
 * one schema version to the next. Steps are ordered and MUST
 * be applied sequentially.
 */
export interface MigrationStep {
  /** Human-readable description of what this step does. */
  readonly description: string;

  /**
   * Optional validator identifier — for future use when migrations
   * include executable validation closures. Currently descriptive only.
   */
  readonly validator?: string;
}

/**
 * MigrationPlan — immutable contract describing how to migrate
 * data from a source schema version to a target schema version.
 */
export interface MigrationPlan {
  /** Source schema identifier. */
  readonly sourceId: SchemaId;

  /** Source schema version. */
  readonly sourceVersion: SchemaVersion;

  /** Target schema identifier (may equal sourceId for version bumps). */
  readonly targetId: SchemaId;

  /** Target schema version. */
  readonly targetVersion: SchemaVersion;

  /**
   * Ordered list of migration steps.
   * Steps MUST be applied in order. An empty array means the migration
   * is a no-op (e.g. compatible version bump with no data change).
   */
  readonly steps: readonly MigrationStep[];

  /**
   * Whether this migration is breaking.
   * A breaking migration means consumers MUST upgrade before producers,
   * or data will be unreadable.
   */
  readonly breaking: boolean;

  /**
   * Whether this migration can be reversed.
   * Reversible migrations have a corresponding reverse plan.
   */
  readonly reversible: boolean;
}

/**
 * MigrationResult — the outcome of a migration.
 *
 * This is a pure contract — no migration is actually executed here.
 * It describes the expected result shape for downstream executors.
 */
export type MigrationResult =
  | {
      readonly success: true;
      readonly outputVersion: SchemaVersion;
    }
  | {
      readonly success: false;
      readonly errors: readonly string[];
    };
