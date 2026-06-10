/**
 * Prompt Registry — centralized prompt management with versioning and A/B testing.
 *
 * Reads prompt definitions from markdown files with YAML frontmatter at build time.
 * At runtime, `registry.get(name)` returns the resolved prompt text with
 * variable substitution.
 */

import { createHash } from 'crypto';

export interface PromptMeta {
  version: number;
  model: string;
  temperature: number;
  maxTokens: number;
  experiment?: string;
  trafficPercent?: number;
}

export interface PromptDefinition {
  name: string;
  meta: PromptMeta;
  template: string;
  /** The raw frontmatter+body source */
  raw: string;
}

class PromptRegistry {
  private prompts = new Map<string, PromptDefinition[]>();

  register(name: string, meta: PromptMeta, template: string, raw: string): void {
    const existing = this.prompts.get(name) ?? [];
    existing.push({ name, meta, template, raw });
    existing.sort((a, b) => b.meta.version - a.meta.version);
    this.prompts.set(name, existing);
  }

  /** Get the latest version of a prompt */
  get(name: string, options?: { variant?: string }): PromptDefinition | null {
    const versions = this.prompts.get(name);
    if (!versions || versions.length === 0) return null;

    if (options?.variant) {
      return versions.find((v) => `v${v.meta.version}` === options.variant) ?? versions[0];
    }
    return versions[0];
  }

  /** Get all versions of a prompt */
  getAllVersions(name: string): PromptDefinition[] {
    return this.prompts.get(name) ?? [];
  }

  /** Resolve template variables {{varName}} with values */
  resolve(prompt: PromptDefinition, variables: Record<string, string | number>): string {
    let text = prompt.template;
    for (const [key, value] of Object.entries(variables)) {
      text = text.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(value));
    }
    return text;
  }

  /** Compute a content hash for cache key */
  hash(prompt: PromptDefinition, variables: Record<string, string | number>): string {
    const resolved = this.resolve(prompt, variables);
    return createHash('sha256').update(resolved).digest('hex').slice(0, 16);
  }

  /** List available prompt names */
  list(): string[] {
    return [...this.prompts.keys()];
  }

  get size(): number {
    return this.prompts.size;
  }
}

export const promptRegistry = new PromptRegistry();

/**
 * Load built-in prompts. In production, this would load from a prompts/
 * directory or fetch from a remote registry. For now, prompts are bundled.
 */
export function loadBuiltinPrompts(): void {
  // Script generation — v1
  promptRegistry.register('script-generation', {
    version: 1, model: 'doubao-pro-32k', temperature: 0.7, maxTokens: 2048, experiment: 'baseline', trafficPercent: 100,
  }, `You are an expert e-commerce video scriptwriter for TikTok Shop.

Given the following product information, generate a short video script (15-60 seconds) that drives sales.

## Product
- Name: {{productTitle}}
- Category: {{productCategory}}
- Target Audience: {{targetAudience}}

## Requirements
- Tone: {{tone}}
- Duration: {{durationTarget}} seconds
- Style: {{stylePreset}}

## Output Format
Return JSON with:
- hook: Attention-grabbing opening line (first 3 seconds)
- scenes: Array of scenes, each with index, narration, visual, durationSeconds, emotion, camera
- cta: Call-to-action closing line`, '');

  // Script generation — v2
  promptRegistry.register('script-generation', {
    version: 2, model: 'doubao-pro-32k', temperature: 0.9, maxTokens: 2048, experiment: 'script-tone-comparison', trafficPercent: 50,
  }, `You are a viral content creator specializing in TikTok Shop product videos.

Given a product, craft a script that feels native to TikTok — authentic, surprising, and shareable. Avoid corporate language.

## Product
- Name: {{productTitle}}
- Category: {{productCategory}}
- Target Audience: {{targetAudience}}

## Creative Direction
- Tone: {{tone}} but infused with genuine enthusiasm
- Duration: {{durationTarget}} seconds
- Style: {{stylePreset}}

## Viral Mechanics
- Open with a pattern interrupt
- Include a hook point every 5-8 seconds
- Use closed-loop storytelling: hook → problem → solution → proof → urgency → CTA

## Output Format
Return JSON with hook, scenes (index, narration, visual, durationSeconds, emotion, camera, hookPoint), and urgency-driven cta.`, '');

  // Compliance
  promptRegistry.register('compliance-check', {
    version: 1, model: 'doubao-pro-32k', temperature: 0.3, maxTokens: 1024,
  }, `You are an e-commerce compliance auditor for TikTok Shop cross-border trade.

Analyze the following video script for compliance risks:
1. exaggerated_claim — absolute terms, false guarantees
2. prohibited_term — medical claims, guaranteed results
3. platform_policy — competitor mentions, off-platform transactions, fake discounts
4. ip_risk — unauthorized brand names, copyrighted material
5. missing_disclaimer — health/financial products lacking required disclaimers

For each issue: category, severity (low/medium/high), description, suggestion.

Script: {{scriptContent}}

Return JSON with overallStatus (passed|flagged|blocked), issues array, and summary.`, '');

  // Storyboard
  promptRegistry.register('storyboard-generation', {
    version: 1, model: 'doubao-pro-32k', temperature: 0.7, maxTokens: 2048,
  }, `You are a video storyboard artist. Convert this script into a visual storyboard.

## Script
{{scriptJson}}

## Style: {{stylePreset}}
## Duration Target: {{durationTarget}}s

For each scene, describe:
- camera: shot type and movement
- visual: detailed visual description
- transition: how to transition from previous scene
- durationFrames: frame count at 30fps
- emotion: intended emotional impact

Return JSON with frames array and styleNotes.`, '');
}
