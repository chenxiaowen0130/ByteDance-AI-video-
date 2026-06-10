# runtime-schema

## What this package owns

- **Branded types:** `SchemaId`, `SchemaVersion`
- **Schema contracts:** `RuntimeSchema`, `MigrationPlan`, `MigrationStep`, `MigrationResult`
- **Pure validators:** schema version parsing/comparison, runtime schema validation, migration plan validation
- **Migration utilities:** `canMigrate`, `isMigrationPathForwardOnly`
- **In-memory schema registry:** `createSchemaRegistry()` with `register`, `get`, `getVersion`, `list`, `registerMigration`, `findMigrationPath`

## What this package explicitly does NOT own

- Schema migration execution (actual data transformation)
- Database schema management (Drizzle, Prisma, etc.)
- Serialization/deserialization of data
- File-based schema storage
- Registry persistence
- Any I/O (network, filesystem, DB)
- Version negotiation protocol

## Dependency rules

- **MUST NOT** depend on any app, server, worker, queue, DB, video-engine, agent-core, or job-processors packages
- **MUST NOT** depend on `execution-law`
- Only dependency: `typescript` (dev), `vitest` (dev)
- Zero runtime dependencies

## Example usage

```typescript
import {
  createSchemaId,
  createSchemaVersion,
  compareSchemaVersions,
  validateRuntimeSchema,
  validateMigrationPlan,
  canMigrate,
  createSchemaRegistry,
} from 'runtime-schema';

// Define schemas
const v1Schema = {
  id: createSchemaId('my-protocol'),
  version: createSchemaVersion('v1.0.0'),
  kind: 'protocol',
};
const v2Schema = {
  id: createSchemaId('my-protocol'),
  version: createSchemaVersion('v2.0.0'),
  kind: 'protocol',
  compatibleWith: [createSchemaVersion('v1.0.0')],
};

// Validate schemas
const v1Result = validateRuntimeSchema(v1Schema);
const v2Result = validateRuntimeSchema(v2Schema);

// Define a migration plan
const plan = {
  sourceId: v1Schema.id,
  sourceVersion: v1Schema.version,
  targetId: v2Schema.id,
  targetVersion: v2Schema.version,
  steps: [
    { description: 'Add new optional field "metadata"' },
    { description: 'Update old field "name" → "title"' },
  ],
  breaking: false,
  reversible: true,
};

// Validate and check migration
if (validateMigrationPlan(plan).ok && canMigrate(v1Schema, v2Schema, plan)) {
  console.log('Migration is valid!');
}

// Use the registry
const registry = createSchemaRegistry();
registry.register(v1Schema);
registry.register(v2Schema);
registry.registerMigration(plan);

const latest = registry.get(createSchemaId('my-protocol'));
console.log('Latest version:', latest?.version); // v2.0.0
```

## Invariants

1. `SchemaId` always has the prefix `sc_` followed by a non-empty body.
2. `SchemaVersion` always matches the pattern `v<major>.<minor>.<patch>`.
3. `compareSchemaVersions` is a pure, total ordering function — it throws on invalid inputs.
4. `createSchemaRegistry()` returns a deterministic, in-memory data structure with no side effects.
5. All validators return `ValidationResult` — they never throw for validation failures.

## Non-goals

- Executable migration scripts
- Schema inference from data
- Protocol buffer / gRPC / Avro codegen
- Version negotiation at runtime
- Schema registry persistence
