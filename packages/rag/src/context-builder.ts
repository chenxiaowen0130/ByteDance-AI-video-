/**
 * Context builder — formats retrieved chunks into LLM prompt context
 * with token budget management.
 */

import type { RetrievalResult } from './retriever';

export interface ContextBuilderOptions {
  maxTokens?: number;
  /** Character-to-token ratio estimate (default: 4 chars/token for Chinese/English mix) */
  charsPerToken?: number;
  /** Format context as bullet points or inline */
  format?: 'bullet' | 'inline';
}

const DEFAULT_MAX_TOKENS = 1500;
const DEFAULT_CHARS_PER_TOKEN = 4;

export class ContextBuilder {
  private maxTokens: number;
  private charsPerToken: number;
  private format: 'bullet' | 'inline';

  constructor(opts: ContextBuilderOptions = {}) {
    this.maxTokens = opts.maxTokens ?? DEFAULT_MAX_TOKENS;
    this.charsPerToken = opts.charsPerToken ?? DEFAULT_CHARS_PER_TOKEN;
    this.format = opts.format ?? 'bullet';
  }

  /**
   * Build a context string from retrieval results, respecting token budget.
   * Truncates results if they exceed the budget.
   */
  build(results: RetrievalResult[], query: string): string {
    const maxChars = this.maxTokens * this.charsPerToken;

    const header = `The following relevant context may help answer the query. Use it if relevant.\n\nQuery: ${query}\n\nContext:\n`;
    let context = header;
    let remaining = maxChars - header.length;

    for (const result of results) {
      const formatted = this.formatResult(result);
      if (formatted.length > remaining) {
        // Truncate to fit remaining budget
        const truncated = formatted.slice(0, remaining - 3) + '...';
        context += truncated;
        break;
      }
      context += formatted;
      remaining -= formatted.length;
    }

    return context;
  }

  private formatResult(result: RetrievalResult): string {
    const scorePct = Math.round(result.score * 100);
    if (this.format === 'bullet') {
      return `- [${result.source}, relevance: ${scorePct}%] ${result.content}\n`;
    }
    return `[${result.source}] ${result.content} `;
  }
}
