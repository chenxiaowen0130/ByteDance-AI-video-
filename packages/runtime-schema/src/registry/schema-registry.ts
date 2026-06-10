import type { SchemaId } from '../contracts/schema-id';
import type { RuntimeSchema } from '../contracts/runtime-schema';
import type { MigrationPlan } from '../contracts/migration-plan';
import { compareSchemaVersions } from '../validators/schema-version';

/**
 * SchemaRegistry — a pure, deterministic, in-memory registry of
 * RuntimeSchemas and MigrationPlans.
 *
 * NO filesystem. NO DB. NO I/O.
 *
 * Operations:
 *  - register(schema)    — add a schema
 *  - get(id)             — retrieve the latest version of a schema
 *  - getVersion(id, ver) — retrieve a specific version
 *  - list()              — list all registered schemas
 *  - registerMigration(plan) — register a migration path
 *  - findMigrationPath(from, to) — find a migration plan between two schemas
 */
export interface SchemaRegistry {
  register(schema: RuntimeSchema): void;
  get(id: SchemaId): RuntimeSchema | undefined;
  getVersion(id: SchemaId, version: string): RuntimeSchema | undefined;
  list(): readonly RuntimeSchema[];
  registerMigration(plan: MigrationPlan): void;
  findMigrationPath(
    sourceId: SchemaId,
    sourceVersion: string,
    targetId: SchemaId,
    targetVersion: string,
  ): MigrationPlan | undefined;
}

/**
 * Creates a new empty SchemaRegistry.
 */
export function createSchemaRegistry(): SchemaRegistry {
  // Schemas keyed by `${id}@${version}`
  const schemas = new Map<string, RuntimeSchema>();
  // Latest version per id
  const latest = new Map<string, RuntimeSchema>();
  // Migrations keyed by `${sourceId}@${sourceVersion}->${targetId}@${targetVersion}`
  const migrations = new Map<string, MigrationPlan>();

  function schemaKey(id: SchemaId, version: string): string {
    return `${id}@${version}`;
  }

  function migrationKey(
    sourceId: SchemaId, sourceVersion: string,
    targetId: SchemaId, targetVersion: string,
  ): string {
    return `${sourceId}@${sourceVersion}->${targetId}@${targetVersion}`;
  }

  return {
    register(schema: RuntimeSchema): void {
      const key = schemaKey(schema.id, schema.version);
      schemas.set(key, schema);

      // Track latest version
      const current = latest.get(schema.id);
      if (!current || compareSchemaVersions(schema.version, current.version) > 0) {
        latest.set(schema.id, schema);
      }
    },

    get(id: SchemaId): RuntimeSchema | undefined {
      return latest.get(id);
    },

    getVersion(id: SchemaId, version: string): RuntimeSchema | undefined {
      return schemas.get(schemaKey(id, version));
    },

    list(): readonly RuntimeSchema[] {
      return Array.from(schemas.values());
    },

    registerMigration(plan: MigrationPlan): void {
      const key = migrationKey(
        plan.sourceId, plan.sourceVersion,
        plan.targetId, plan.targetVersion,
      );
      migrations.set(key, plan);
    },

    findMigrationPath(
      sourceId: SchemaId,
      sourceVersion: string,
      targetId: SchemaId,
      targetVersion: string,
    ): MigrationPlan | undefined {
      // Direct match
      const directKey = migrationKey(sourceId, sourceVersion, targetId, targetVersion);
      const direct = migrations.get(directKey);
      if (direct) return direct;

      // If same schema id, search for any migration from sourceVersion to targetVersion
      if (sourceId === targetId) {
        for (const [, plan] of migrations) {
          if (
            plan.sourceId === sourceId &&
            plan.sourceVersion === sourceVersion &&
            plan.targetId === targetId &&
            plan.targetVersion === targetVersion
          ) {
            return plan;
          }
        }
      }

      return undefined;
    },
  };
}
