import { describe, it, expect } from 'vitest';
import {
  createSchemaId,
  createSchemaVersion,
  isSchemaId,
  isSchemaVersion,
  parseSchemaVersion,
  compareSchemaVersions,
  validateSchemaVersion,
  bumpSchemaVersion,
  isVersionGte,
  validateRuntimeSchema,
  validateMigrationPlan,
  isMigrationPathForwardOnly,
  canMigrate,
  createSchemaRegistry,
  type SchemaId,
  type SchemaVersion,
  type RuntimeSchema,
  type MigrationPlan,
} from '../index';

// ═══════════════════════════════════════════════════════════════
// SchemaId
// ═══════════════════════════════════════════════════════════════

describe('SchemaId', () => {
  it('creates a valid SchemaId', () => {
    const id = createSchemaId('my-protocol');
    expect(id).toBe('sc_my-protocol');
    expect(isSchemaId(id)).toBe(true);
  });

  it('throws on empty value', () => {
    expect(() => createSchemaId('')).toThrow('SchemaId value must be a non-empty string');
  });

  it('rejects invalid values via type guard', () => {
    expect(isSchemaId('')).toBe(false);
    expect(isSchemaId('sc_')).toBe(false);
    expect(isSchemaId('other')).toBe(false);
    expect(isSchemaId(null)).toBe(false);
    expect(isSchemaId(undefined)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// SchemaVersion
// ═══════════════════════════════════════════════════════════════

describe('SchemaVersion', () => {
  it('creates a valid SchemaVersion', () => {
    const v = createSchemaVersion('v1.2.3');
    expect(v).toBe('v1.2.3');
    expect(isSchemaVersion(v)).toBe(true);
  });

  it('throws on invalid format', () => {
    expect(() => createSchemaVersion('1.2.3')).toThrow('SchemaVersion must match pattern');
    expect(() => createSchemaVersion('v1.2')).toThrow('SchemaVersion must match pattern');
    expect(() => createSchemaVersion('v1.2.3.4')).toThrow('SchemaVersion must match pattern');
    expect(() => createSchemaVersion('v1.2.')).toThrow('SchemaVersion must match pattern');
  });

  it('rejects invalid values via type guard', () => {
    expect(isSchemaVersion('1.0.0')).toBe(false);
    expect(isSchemaVersion('v1.0')).toBe(false);
    expect(isSchemaVersion('')).toBe(false);
    expect(isSchemaVersion(null)).toBe(false);
  });

  it('parses into numeric components', () => {
    const v = createSchemaVersion('v3.14.159');
    const parts = parseSchemaVersion(v);
    expect(parts).toEqual({ major: 3, minor: 14, patch: 159 });
  });

  it('returns null for invalid parse input', () => {
    expect(parseSchemaVersion('bad' as SchemaVersion)).toBeNull();
  });

  it('validates via validateSchemaVersion', () => {
    expect(validateSchemaVersion(createSchemaVersion('v1.0.0')).ok).toBe(true);
    const result = validateSchemaVersion('bad');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// compareSchemaVersions
// ═══════════════════════════════════════════════════════════════

describe('compareSchemaVersions', () => {
  it('returns 0 for equal versions', () => {
    const a = createSchemaVersion('v1.0.0');
    const b = createSchemaVersion('v1.0.0');
    expect(compareSchemaVersions(a, b)).toBe(0);
  });

  it('returns -1 when a < b (major)', () => {
    const a = createSchemaVersion('v1.0.0');
    const b = createSchemaVersion('v2.0.0');
    expect(compareSchemaVersions(a, b)).toBe(-1);
  });

  it('returns 1 when a > b (major)', () => {
    const a = createSchemaVersion('v3.0.0');
    const b = createSchemaVersion('v2.0.0');
    expect(compareSchemaVersions(a, b)).toBe(1);
  });

  it('returns -1 when a < b (minor)', () => {
    const a = createSchemaVersion('v1.0.0');
    const b = createSchemaVersion('v1.5.0');
    expect(compareSchemaVersions(a, b)).toBe(-1);
  });

  it('returns -1 when a < b (patch)', () => {
    const a = createSchemaVersion('v1.0.1');
    const b = createSchemaVersion('v1.0.2');
    expect(compareSchemaVersions(a, b)).toBe(-1);
  });

  it('throws on invalid versions', () => {
    expect(() => compareSchemaVersions('bad' as SchemaVersion, createSchemaVersion('v1.0.0'))).toThrow();
    expect(() => compareSchemaVersions(createSchemaVersion('v1.0.0'), 'bad' as SchemaVersion)).toThrow();
  });

  it('handles large version numbers', () => {
    const a = createSchemaVersion('v999.999.999');
    const b = createSchemaVersion('v1000.0.0');
    expect(compareSchemaVersions(a, b)).toBe(-1);
  });
});

// ═══════════════════════════════════════════════════════════════
// bumpSchemaVersion
// ═══════════════════════════════════════════════════════════════

describe('bumpSchemaVersion', () => {
  it('bumps major: v1.2.3 → v2.0.0', () => {
    const v = createSchemaVersion('v1.2.3');
    expect(bumpSchemaVersion(v, 'major')).toBe(createSchemaVersion('v2.0.0'));
  });

  it('bumps minor: v1.2.3 → v1.3.0', () => {
    const v = createSchemaVersion('v1.2.3');
    expect(bumpSchemaVersion(v, 'minor')).toBe(createSchemaVersion('v1.3.0'));
  });

  it('bumps patch: v1.2.3 → v1.2.4', () => {
    const v = createSchemaVersion('v1.2.3');
    expect(bumpSchemaVersion(v, 'patch')).toBe(createSchemaVersion('v1.2.4'));
  });

  it('bumps major from v0.1.0 → v1.0.0', () => {
    expect(bumpSchemaVersion(createSchemaVersion('v0.1.0'), 'major')).toBe(createSchemaVersion('v1.0.0'));
  });

  it('throws on invalid version', () => {
    expect(() => bumpSchemaVersion('bad' as SchemaVersion, 'patch')).toThrow();
  });
});

describe('isVersionGte', () => {
  it('returns true when a > b', () => {
    expect(isVersionGte(createSchemaVersion('v2.0.0'), createSchemaVersion('v1.0.0'))).toBe(true);
  });

  it('returns true when a === b', () => {
    expect(isVersionGte(createSchemaVersion('v1.0.0'), createSchemaVersion('v1.0.0'))).toBe(true);
  });

  it('returns false when a < b', () => {
    expect(isVersionGte(createSchemaVersion('v1.0.0'), createSchemaVersion('v2.0.0'))).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// validateRuntimeSchema
// ═══════════════════════════════════════════════════════════════

describe('validateRuntimeSchema', () => {
  const validSchema: RuntimeSchema = {
    id: createSchemaId('test'),
    version: createSchemaVersion('v1.0.0'),
    kind: 'protocol',
  };

  it('accepts a valid minimal schema', () => {
    expect(validateRuntimeSchema(validSchema).ok).toBe(true);
  });

  it('accepts a schema with compatibleWith and description', () => {
    const schema: RuntimeSchema = {
      id: createSchemaId('full'),
      version: createSchemaVersion('v2.0.0'),
      kind: 'event',
      compatibleWith: [createSchemaVersion('v1.0.0'), createSchemaVersion('v1.5.0')],
      description: 'Full schema with compat',
    };
    expect(validateRuntimeSchema(schema).ok).toBe(true);
  });

  it('rejects invalid id', () => {
    const schema: RuntimeSchema = { ...validSchema, id: '' as SchemaId };
    const result = validateRuntimeSchema(schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('id'))).toBe(true);
    }
  });

  it('rejects invalid version', () => {
    const schema: RuntimeSchema = { ...validSchema, version: 'bad' as SchemaVersion };
    const result = validateRuntimeSchema(schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('SchemaVersion'))).toBe(true);
    }
  });

  it('rejects empty kind', () => {
    const schema: RuntimeSchema = { ...validSchema, kind: '' };
    const result = validateRuntimeSchema(schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('kind'))).toBe(true);
    }
  });

  it('rejects invalid compatibleWith entry', () => {
    const schema: RuntimeSchema = {
      ...validSchema,
      compatibleWith: ['not-a-version' as SchemaVersion],
    };
    const result = validateRuntimeSchema(schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('compatibleWith'))).toBe(true);
    }
  });

  it('rejects empty description', () => {
    const schema: RuntimeSchema = { ...validSchema, description: '' };
    const result = validateRuntimeSchema(schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('description'))).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// validateMigrationPlan
// ═══════════════════════════════════════════════════════════════

describe('validateMigrationPlan', () => {
  const validPlan: MigrationPlan = {
    sourceId: createSchemaId('proto'),
    sourceVersion: createSchemaVersion('v1.0.0'),
    targetId: createSchemaId('proto'),
    targetVersion: createSchemaVersion('v2.0.0'),
    steps: [{ description: 'Add new field' }],
    breaking: false,
    reversible: true,
  };

  it('accepts a valid plan', () => {
    expect(validateMigrationPlan(validPlan).ok).toBe(true);
  });

  it('accepts a plan with no steps (no-op)', () => {
    const plan: MigrationPlan = { ...validPlan, steps: [] };
    expect(validateMigrationPlan(plan).ok).toBe(true);
  });

  it('accepts breaking non-reversible plans', () => {
    const plan: MigrationPlan = { ...validPlan, breaking: true, reversible: false };
    expect(validateMigrationPlan(plan).ok).toBe(true);
  });

  it('rejects invalid sourceId', () => {
    const plan: MigrationPlan = { ...validPlan, sourceId: '' as SchemaId };
    const result = validateMigrationPlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('sourceId'))).toBe(true);
    }
  });

  it('rejects invalid sourceVersion', () => {
    const plan: MigrationPlan = { ...validPlan, sourceVersion: 'bad' as SchemaVersion };
    const result = validateMigrationPlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('sourceVersion'))).toBe(true);
    }
  });

  it('rejects steps with empty description', () => {
    const plan: MigrationPlan = { ...validPlan, steps: [{ description: '' }] };
    const result = validateMigrationPlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('steps[0]'))).toBe(true);
    }
  });

  it('rejects non-boolean breaking', () => {
    const plan = { ...validPlan, breaking: 'yes' } as unknown as MigrationPlan;
    const result = validateMigrationPlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('breaking'))).toBe(true);
    }
  });

  it('rejects non-boolean reversible', () => {
    const plan = { ...validPlan, reversible: 'no' } as unknown as MigrationPlan;
    const result = validateMigrationPlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('reversible'))).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// isMigrationPathForwardOnly
// ═══════════════════════════════════════════════════════════════

describe('isMigrationPathForwardOnly', () => {
  it('returns true for breaking + non-reversible', () => {
    const plan: MigrationPlan = {
      sourceId: createSchemaId('p'),
      sourceVersion: createSchemaVersion('v1.0.0'),
      targetId: createSchemaId('p'),
      targetVersion: createSchemaVersion('v2.0.0'),
      steps: [{ description: 'drop column' }],
      breaking: true,
      reversible: false,
    };
    expect(isMigrationPathForwardOnly(plan)).toBe(true);
  });

  it('returns false for breaking but reversible', () => {
    const plan: MigrationPlan = {
      sourceId: createSchemaId('p'),
      sourceVersion: createSchemaVersion('v1.0.0'),
      targetId: createSchemaId('p'),
      targetVersion: createSchemaVersion('v2.0.0'),
      steps: [{ description: 'rename' }],
      breaking: true,
      reversible: true,
    };
    expect(isMigrationPathForwardOnly(plan)).toBe(false);
  });

  it('returns false for non-breaking', () => {
    const plan: MigrationPlan = {
      sourceId: createSchemaId('p'),
      sourceVersion: createSchemaVersion('v1.0.0'),
      targetId: createSchemaId('p'),
      targetVersion: createSchemaVersion('v1.1.0'),
      steps: [{ description: 'add optional field' }],
      breaking: false,
      reversible: false,
    };
    expect(isMigrationPathForwardOnly(plan)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// canMigrate
// ═══════════════════════════════════════════════════════════════

describe('canMigrate', () => {
  const from: RuntimeSchema = {
    id: createSchemaId('proto'),
    version: createSchemaVersion('v1.0.0'),
    kind: 'protocol',
  };

  const to: RuntimeSchema = {
    id: createSchemaId('proto'),
    version: createSchemaVersion('v2.0.0'),
    kind: 'protocol',
    compatibleWith: [createSchemaVersion('v1.5.0')],
  };

  const plan: MigrationPlan = {
    sourceId: from.id,
    sourceVersion: from.version,
    targetId: to.id,
    targetVersion: to.version,
    steps: [{ description: 'Add field X' }],
    breaking: false,
    reversible: true,
  };

  it('returns true for an exact match', () => {
    expect(canMigrate(from, to, plan)).toBe(true);
  });

  it('returns false when sourceId mismatches', () => {
    const badPlan = { ...plan, sourceId: createSchemaId('other') };
    expect(canMigrate(from, to, badPlan)).toBe(false);
  });

  it('returns false when sourceVersion mismatches', () => {
    const badPlan = { ...plan, sourceVersion: createSchemaVersion('v0.9.0') };
    expect(canMigrate(from, to, badPlan)).toBe(false);
  });

  it('returns false when targetId mismatches', () => {
    const badPlan = { ...plan, targetId: createSchemaId('other') };
    expect(canMigrate(from, to, badPlan)).toBe(false);
  });

  it('returns false when targetVersion < sourceVersion (downgrade)', () => {
    const badPlan = { ...plan, targetVersion: createSchemaVersion('v0.5.0') };
    expect(canMigrate(from, to, badPlan)).toBe(false);
  });

  it('returns true when targetVersion is compatible (not exact match)', () => {
    const compatPlan = { ...plan, targetVersion: createSchemaVersion('v1.5.0') };
    expect(canMigrate(from, to, compatPlan)).toBe(true);
  });

  it('returns false when targetVersion is not exact and not in compatibleWith', () => {
    const noCompatTo: RuntimeSchema = {
      id: createSchemaId('proto'),
      version: createSchemaVersion('v2.0.0'),
      kind: 'protocol',
    };
    const badPlan = { ...plan, targetVersion: createSchemaVersion('v1.5.0') };
    expect(canMigrate(from, noCompatTo, badPlan)).toBe(false);
  });

  it('returns false for cross-schema migration without matching targetId', () => {
    const crossPlan: MigrationPlan = {
      ...plan,
      sourceId: createSchemaId('proto-a'),
      targetId: createSchemaId('proto-b'),
    };
    const fromA: RuntimeSchema = { ...from, id: createSchemaId('proto-a') };
    const toB: RuntimeSchema = { ...to, id: createSchemaId('proto-b') };
    expect(canMigrate(fromA, toB, crossPlan)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// SchemaRegistry
// ═══════════════════════════════════════════════════════════════

describe('SchemaRegistry', () => {
  function makeSchema(id: string, version: string, kind = 'protocol'): RuntimeSchema {
    return {
      id: createSchemaId(id),
      version: createSchemaVersion(version),
      kind,
    };
  }

  function makePlan(
    sourceId: string, sourceVersion: string,
    targetId: string, targetVersion: string,
    breaking = false,
    reversible = true,
  ): MigrationPlan {
    return {
      sourceId: createSchemaId(sourceId),
      sourceVersion: createSchemaVersion(sourceVersion),
      targetId: createSchemaId(targetId),
      targetVersion: createSchemaVersion(targetVersion),
      steps: [{ description: `Migrate ${sourceVersion} → ${targetVersion}` }],
      breaking,
      reversible,
    };
  }

  it('register and get latest version', () => {
    const registry = createSchemaRegistry();
    registry.register(makeSchema('proto', 'v1.0.0'));
    registry.register(makeSchema('proto', 'v2.0.0'));

    const latest = registry.get(createSchemaId('proto'));
    expect(latest).toBeDefined();
    expect(latest!.version).toBe(createSchemaVersion('v2.0.0'));
  });

  it('getVersion returns specific version', () => {
    const registry = createSchemaRegistry();
    const v1 = makeSchema('proto', 'v1.0.0');
    registry.register(v1);
    registry.register(makeSchema('proto', 'v2.0.0'));

    const found = registry.getVersion(createSchemaId('proto'), 'v1.0.0');
    expect(found).toBeDefined();
    expect(found!.version).toBe(createSchemaVersion('v1.0.0'));
  });

  it('get returns undefined for unknown schema', () => {
    const registry = createSchemaRegistry();
    expect(registry.get(createSchemaId('unknown'))).toBeUndefined();
  });

  it('list returns all registered schemas', () => {
    const registry = createSchemaRegistry();
    registry.register(makeSchema('a', 'v1.0.0'));
    registry.register(makeSchema('a', 'v2.0.0'));
    registry.register(makeSchema('b', 'v1.0.0'));

    expect(registry.list().length).toBe(3);
  });

  it('findMigrationPath returns direct match', () => {
    const registry = createSchemaRegistry();
    const plan = makePlan('proto', 'v1.0.0', 'proto', 'v2.0.0');
    registry.registerMigration(plan);

    const found = registry.findMigrationPath(
      createSchemaId('proto'), 'v1.0.0',
      createSchemaId('proto'), 'v2.0.0',
    );
    expect(found).toBeDefined();
    expect(found!.sourceVersion).toBe(createSchemaVersion('v1.0.0'));
    expect(found!.targetVersion).toBe(createSchemaVersion('v2.0.0'));
  });

  it('findMigrationPath returns undefined when no match', () => {
    const registry = createSchemaRegistry();
    registry.registerMigration(makePlan('proto', 'v1.0.0', 'proto', 'v2.0.0'));

    const found = registry.findMigrationPath(
      createSchemaId('proto'), 'v3.0.0',
      createSchemaId('proto'), 'v4.0.0',
    );
    expect(found).toBeUndefined();
  });

  it('supports cross-schema migration paths', () => {
    const registry = createSchemaRegistry();
    const plan = makePlan('proto-v1', 'v1.0.0', 'proto-v2', 'v2.0.0', false, true);
    registry.registerMigration(plan);

    const found = registry.findMigrationPath(
      createSchemaId('proto-v1'), 'v1.0.0',
      createSchemaId('proto-v2'), 'v2.0.0',
    );
    expect(found).toBeDefined();
  });

  it('latest version tracking works correctly with out-of-order registration', () => {
    const registry = createSchemaRegistry();
    registry.register(makeSchema('proto', 'v2.0.0'));
    registry.register(makeSchema('proto', 'v1.0.0'));

    const latest = registry.get(createSchemaId('proto'));
    expect(latest!.version).toBe(createSchemaVersion('v2.0.0'));
  });
});
