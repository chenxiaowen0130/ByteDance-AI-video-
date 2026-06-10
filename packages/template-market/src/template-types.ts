/**
 * Template Types — schema for shareable video composition templates.
 *
 * A template packages a full SceneComposition plus metadata
 * (category, tags, preview thumbnail) into a portable,
 * versioned format that can be shared between users.
 */

import { z } from 'zod';

// ── Template Metadata ───────────────────────────────────────────

export const TemplateCategorySchema = z.enum([
  'productShowcase',
  'unboxing',
  'tutorial',
  'testimonial',
  'trending',
  'promotion',
  'lifestyle',
  'comparison',
  'seasonal',
  'custom',
]);
export type TemplateCategory = z.infer<typeof TemplateCategorySchema>;

export const TemplateDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
export type TemplateDifficulty = z.infer<typeof TemplateDifficultySchema>;

export const TemplateMetaSchema = z.object({
  /** Unique template ID (generated on publish). */
  id: z.string().min(1),
  /** Human-readable name. */
  name: z.string().min(1).max(100),
  /** Short description for search/browse. */
  description: z.string().max(500),
  /** Author identifier. */
  author: z.string(),
  /** Template category. */
  category: TemplateCategorySchema,
  /** Difficulty level. */
  difficulty: TemplateDifficultySchema,
  /** Search tags. */
  tags: z.array(z.string()).default([]),
  /** Preview thumbnail (URL or data URI). */
  thumbnailUrl: z.string().optional(),
  /** Target aspect ratio. */
  aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).default('9:16'),
  /** Expected duration in seconds. */
  durationSeconds: z.number().positive().max(180),
  /** Number of scenes. */
  sceneCount: z.number().int().positive(),
  /** Number of times this template has been used. */
  useCount: z.number().int().default(0),
  /** Number of likes/stars. */
  rating: z.number().min(0).max(5).default(0),
  /** Template schema version (for migration). */
  schemaVersion: z.number().int().default(1),
  /** When this template was published. */
  publishedAt: z.number(),
  /** When this template was last updated. */
  updatedAt: z.number(),
});
export type TemplateMeta = z.infer<typeof TemplateMetaSchema>;

// ── Template (Meta + Composition) ───────────────────────────────

export const TemplateSchema = z.object({
  meta: TemplateMetaSchema,
  /** The serialized SceneComposition. */
  composition: z.unknown(),
  /** Optional: default values for template variables. */
  placeholderValues: z.record(z.string(), z.string()).optional(),
  /** Optional: list of variable slots the user must fill in. */
  variableSlots: z.array(z.object({
    key: z.string(),
    label: z.string(),
    type: z.enum(['text', 'image', 'video', 'color', 'number']),
    defaultValue: z.string().optional(),
    required: z.boolean().default(true),
  })).optional(),
});
export type Template = z.infer<typeof TemplateSchema>;

// ── Search / Filter ─────────────────────────────────────────────

export interface TemplateFilter {
  category?: TemplateCategory;
  difficulty?: TemplateDifficulty;
  tags?: string[];
  aspectRatio?: string;
  search?: string;
  sortBy?: 'popular' | 'newest' | 'rating' | 'name';
  minDuration?: number;
  maxDuration?: number;
}

export interface TemplateSearchResult {
  templates: TemplateMeta[];
  total: number;
  page: number;
  pageSize: number;
}
