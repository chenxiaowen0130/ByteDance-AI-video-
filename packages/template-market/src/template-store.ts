/**
 * Template Store — in-memory store for template management with
 * search, filter, and ranking capabilities.
 *
 * In production, this would be backed by a database (via packages/db).
 * The in-memory implementation supports instant search/filter for
 * the template marketplace UI.
 */

import type {
  Template,
  TemplateMeta,
  TemplateFilter,
  TemplateSearchResult,
} from './template-types';

class TemplateStore {
  private templates = new Map<string, Template>();

  /** Publish a new template. */
  publish(template: Template): void {
    this.templates.set(template.meta.id, template);
  }

  /** Remove a template. */
  unpublish(templateId: string): boolean {
    return this.templates.delete(templateId);
  }

  /** Get a template by ID. */
  get(templateId: string): Template | undefined {
    return this.templates.get(templateId);
  }

  /** Get template metadata only (for listings). */
  getMeta(templateId: string): TemplateMeta | undefined {
    return this.templates.get(templateId)?.meta;
  }

  /** Increment use count (when a user applies this template). */
  recordUse(templateId: string): void {
    const template = this.templates.get(templateId);
    if (template) {
      template.meta.useCount++;
    }
  }

  /** Update rating (rolling average). */
  rateTemplate(templateId: string, rating: number): void {
    const template = this.templates.get(templateId);
    if (template && rating >= 1 && rating <= 5) {
      // Simple rolling average: assume previous ratings were all at the current avg
      const prevRating = template.meta.rating;
      template.meta.rating = Math.round(((prevRating + rating) / 2) * 10) / 10;
    }
  }

  /**
   * Search and filter templates.
   * Returns paginated results sorted by the specified criterion.
   */
  search(filter: TemplateFilter = {}, page = 1, pageSize = 20): TemplateSearchResult {
    let results = [...this.templates.values()];

    // Apply filters
    if (filter.category) {
      results = results.filter((t) => t.meta.category === filter.category);
    }
    if (filter.difficulty) {
      results = results.filter((t) => t.meta.difficulty === filter.difficulty);
    }
    if (filter.tags && filter.tags.length > 0) {
      results = results.filter((t) =>
        filter.tags!.some((tag) => t.meta.tags.includes(tag)),
      );
    }
    if (filter.aspectRatio) {
      results = results.filter((t) => t.meta.aspectRatio === filter.aspectRatio);
    }
    if (filter.minDuration !== undefined) {
      results = results.filter((t) => t.meta.durationSeconds >= filter.minDuration!);
    }
    if (filter.maxDuration !== undefined) {
      results = results.filter((t) => t.meta.durationSeconds <= filter.maxDuration!);
    }
    if (filter.search) {
      const query = filter.search.toLowerCase();
      results = results.filter(
        (t) =>
          t.meta.name.toLowerCase().includes(query) ||
          t.meta.description.toLowerCase().includes(query) ||
          t.meta.tags.some((tag) => tag.toLowerCase().includes(query)) ||
          t.meta.author.toLowerCase().includes(query),
      );
    }

    // Sort
    const sortBy = filter.sortBy ?? 'popular';
    results.sort((a, b) => {
      switch (sortBy) {
        case 'popular': return b.meta.useCount - a.meta.useCount;
        case 'newest': return b.meta.publishedAt - a.meta.publishedAt;
        case 'rating': return b.meta.rating - a.meta.rating;
        case 'name': return a.meta.name.localeCompare(b.meta.name);
        default: return 0;
      }
    });

    // Paginate
    const total = results.length;
    const start = (page - 1) * pageSize;
    const paged = results.slice(start, start + pageSize);

    return {
      templates: paged.map((t) => t.meta),
      total,
      page,
      pageSize,
    };
  }

  /** Get all unique tags across templates. */
  getAllTags(): string[] {
    const tagSet = new Set<string>();
    for (const template of this.templates.values()) {
      for (const tag of template.meta.tags) {
        tagSet.add(tag);
      }
    }
    return [...tagSet].sort();
  }

  /** Get total number of templates. */
  get count(): number {
    return this.templates.size;
  }

  /** Bulk import templates (e.g., from a marketplace API). */
  importBatch(templates: Template[]): number {
    let imported = 0;
    for (const template of templates) {
      if (!this.templates.has(template.meta.id)) {
        this.templates.set(template.meta.id, template);
        imported++;
      }
    }
    return imported;
  }
}

export const templateStore = new TemplateStore();
