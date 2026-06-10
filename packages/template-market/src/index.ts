// ═══════════════════════════════════════════════════════════════
// Template Marketplace — shareable video composition templates
// ═══════════════════════════════════════════════════════════════

export {
  serializeTemplate,
  deserializeTemplate,
  exportTemplate,
  importTemplate,
  exportCompositionBundle,
  importCompositionBundle,
} from './template-serializer';

export { templateStore } from './template-store';

export { TemplateSchema, TemplateCategorySchema, TemplateDifficultySchema, TemplateMetaSchema } from './template-types';
export type {
  Template,
  TemplateMeta,
  TemplateCategory,
  TemplateDifficulty,
  TemplateFilter,
  TemplateSearchResult,
} from './template-types';
