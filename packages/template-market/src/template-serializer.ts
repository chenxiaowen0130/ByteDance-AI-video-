/**
 * Template Serializer — serializes/deserializes SceneComposition to/from
 * a portable template format with versioning support.
 *
 * Handles:
 *  - Stripping runtime-specific data (cached fingerprints, timestamps)
 *  - Normalizing asset URLs for portability
 *  - Version migration for forward/backward compatibility
 */

import type { SceneComposition } from 'shared';
import type { Template, TemplateMeta } from './template-types';

const CURRENT_SCHEMA_VERSION = 1;

/**
 * Serialize a SceneComposition into a shareable Template.
 * Strips local state and normalizes for portability.
 */
export function serializeTemplate(
  composition: SceneComposition,
  meta: Omit<TemplateMeta, 'id' | 'schemaVersion' | 'publishedAt' | 'updatedAt' | 'useCount' | 'rating'>,
): Template {
  const now = Date.now();
  const id = generateTemplateId(meta.name, meta.author);

  // Deep clone and sanitize the composition
  const sanitized = sanitizeComposition(composition);

  return {
    meta: {
      ...meta,
      id,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      publishedAt: now,
      updatedAt: now,
      useCount: 0,
      rating: 0,
    },
    composition: sanitized,
  };
}

/**
 * Deserialize a Template back into a usable SceneComposition.
 * Handles schema migration if the template version is older.
 */
export function deserializeTemplate(template: Template): {
  composition: SceneComposition;
  meta: TemplateMeta;
} {
  let migrated = template;

  // Apply migrations for older schema versions
  if (template.meta.schemaVersion < CURRENT_SCHEMA_VERSION) {
    migrated = migrateTemplate(template, CURRENT_SCHEMA_VERSION);
  }

  return {
    composition: migrated.composition as SceneComposition,
    meta: migrated.meta,
  };
}

/**
 * Export a template to a JSON string for file download or API transfer.
 */
export function exportTemplate(template: Template): string {
  return JSON.stringify(template, null, 2);
}

/**
 * Import a template from a JSON string.
 */
export function importTemplate(json: string): Template | null {
  try {
    const parsed = JSON.parse(json);
    if (!parsed.meta || !parsed.composition) return null;
    return parsed as Template;
  } catch {
    return null;
  }
}

/**
 * Export a minimal template bundle (composition only, no metadata)
 * for lightweight sharing between trusted peers.
 */
export function exportCompositionBundle(composition: SceneComposition): string {
  const sanitized = sanitizeComposition(composition);
  return JSON.stringify(sanitized);
}

/**
 * Import a composition bundle.
 */
export function importCompositionBundle(json: string): SceneComposition | null {
  try {
    return JSON.parse(json) as SceneComposition;
  } catch {
    return null;
  }
}

// ── Internal helpers ────────────────────────────────────────────

function sanitizeComposition(composition: SceneComposition): unknown {
  // Deep clone
  const sanitized = JSON.parse(JSON.stringify(composition)) as Record<string, unknown>;

  // Remove fingerprints (will be recomputed on import)
  if (sanitized.fingerprint) {
    sanitized.fingerprint = { nodeHash: '', graphHash: '', frameRange: { start: 0, end: 0 } };
  }

  // Remove timestamp
  sanitized.updatedAt = 0;

  // Normalize asset URLs — replace local paths with placeholders
  sanitizeNodes(sanitized.nodes as Record<string, Record<string, unknown>>);

  return sanitized;
}

function sanitizeNodes(nodes: Record<string, Record<string, unknown>>): void {
  for (const node of Object.values(nodes)) {
    // Replace local asset URLs with descriptive placeholders
    if (typeof node.assetUrl === 'string' && node.assetUrl.startsWith('/')) {
      const filename = node.assetUrl.split('/').pop() ?? 'asset';
      node.assetUrl = `{{assets.${filename}}}`;
    }

    // Remove cached fingerprints if present
    delete node.fingerprint;
  }
}

function generateTemplateId(name: string, author: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const authorSlug = author.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
  return `tmpl_${authorSlug}_${slug}_${Date.now().toString(36)}`;
}

function migrateTemplate(template: Template, _targetVersion: number): Template {
  let current = { ...template };

  // Version 0 → 1: add difficulty if missing
  if (current.meta.schemaVersion < 1) {
    current = {
      ...current,
      meta: {
        ...current.meta,
        difficulty: (current.meta as Record<string, unknown>).difficulty as TemplateMeta['difficulty'] ?? 'beginner',
        schemaVersion: 1,
      },
    };
  }

  // Future migrations go here

  return current;
}
