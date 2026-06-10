import type { RuntimeSchema } from '../contracts/runtime-schema';
import type { MigrationPlan } from '../contracts/migration-plan';
import { compareSchemaVersions } from '../validators/schema-version';

/**
 * Checks whether `from` can be migrated to `to` using the given plan.
 *
 * The plan is valid when:
 *  1. The plan's sourceId matches `from.id`
 *  2. The plan's sourceVersion matches `from.version`
 *  3. The plan's targetId matches `to.id`
 *  4. The plan's targetVersion is >= sourceVersion (forward migration)
 *  5. The target version equals or is compatible with `to.version`
 */
export function canMigrate(
  from: RuntimeSchema,
  to: RuntimeSchema,
  plan: MigrationPlan,
): boolean {
  // Source must match
  if (plan.sourceId !== from.id) return false;
  if (plan.sourceVersion !== from.version) return false;

  // Target must match
  if (plan.targetId !== to.id) return false;

  // Target version must be >= source version (forward)
  try {
    if (compareSchemaVersions(plan.targetVersion, plan.sourceVersion) < 0) {
      return false;
    }
  } catch {
    return false;
  }

  // Target version must match `to.version` or be compatible
  if (plan.targetVersion !== to.version) {
    if (to.compatibleWith && to.compatibleWith.includes(plan.targetVersion)) {
      return true;
    }
    return false;
  }

  return true;
}
