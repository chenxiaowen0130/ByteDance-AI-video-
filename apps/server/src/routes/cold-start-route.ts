import { Hono } from 'hono';
import { db, coldStartBundles, scripts } from 'db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { WorkflowRuntime, createLLMClient, type StylePreset } from 'agent-core';
import { createProductionRenderDeps } from 'job-processors';
import * as metrics from '../lib/metrics';
import { resolveLLMConfig } from '../lib/llm-config';
import { sanitizePromptInput } from '../lib/sanitize-prompt';
import { getCorrelationId } from '../lib/correlation-id';

export const coldStartRoute = new Hono();

// ── Helpers ───────────────────────────────────────────────────

function asStylePreset(raw: string): StylePreset {
  const allowed: StylePreset[] = ['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech'];
  return allowed.includes(raw as StylePreset) ? (raw as StylePreset) : 'commercial';
}

// ── Types ─────────────────────────────────────────────────────

interface VariantPlan {
  hookType: string;
  style: string;
  tone: string;
  promptFocus: string;
  creativeAngle: string;
}

interface BundleVariant extends VariantPlan {
  scriptId: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
}

// ── Diversification matrix prompt ─────────────────────────────

function buildDiversificationPrompt(params: {
  productTitle: string;
  productCategory: string;
  targetAudience: string;
  campaignGoal: string;
  bundleSize: number;
}): string {
  return `You are an expert ad creative strategist specialising in TikTok/short-form video ads.

Product: "${params.productTitle}" (category: ${params.productCategory})
Target audience: ${params.targetAudience}
Campaign goal: ${params.campaignGoal}
Bundle size: ${params.bundleSize} variants

Generate a diversification matrix with exactly ${params.bundleSize} creative variants.
Each variant must use a DISTINCT combination of hookType, style, tone, and creative angle so the ad algorithm can rapidly test which resonates best.

Available hookTypes: problem-solution, curiosity-gap, social-proof, transformation, lifestyle-appeal, before-after
Available styles: cinematic, commercial, documentary, luxury, tech
Available tones: urgent, friendly, authoritative, emotional, humorous, informative

Return ONLY valid JSON:
{
  "variants": [
    {
      "hookType": string,
      "style": string,
      "tone": string,
      "promptFocus": string (e.g. "功能演示", "使用场景", "用户见证", "促销转化", "情感共鸣"),
      "creativeAngle": string (1-2 sentences describing the unique creative approach)
    }
  ]
}

Ensure maximum diversity across the ${params.bundleSize} variants. No two variants should share the same hookType AND style combination.`;
}

// ── POST /api/cold-start/bundle ───────────────────────────────

coldStartRoute.post('/bundle', async (c) => {
  const body = await c.req.json<{
    projectId: string;
    productTitle?: string;
    productCategory?: string;
    targetAudience?: string;
    campaignGoal?: string;
    bundleSize?: number;
  }>();

  if (!body.projectId) return c.json({ error: 'projectId is required' }, 400);

  const productTitle    = sanitizePromptInput(body.productTitle    ?? 'Product',           200);
  const productCategory = sanitizePromptInput(body.productCategory ?? 'generic',            100);
  const targetAudience  = sanitizePromptInput(body.targetAudience  ?? 'general audience',   200);
  const campaignGoal    = sanitizePromptInput(body.campaignGoal    ?? 'Drive purchases and brand awareness', 300);
  const bundleSize = Math.min(5, Math.max(3, Number(body.bundleSize) || 3));

  // Step 1: LLM generates diversification matrix
  const llmCfg = resolveLLMConfig({ maxTokens: 2048, temperature: 0.9 });
  const llmClient = createLLMClient({
    provider: llmCfg.provider,
    apiKey: llmCfg.apiKey ?? '',
    modelName: llmCfg.modelName,
    baseUrl: llmCfg.baseUrl,
    maxTokens: llmCfg.maxTokens ?? 2048,
    temperature: llmCfg.temperature ?? 0.9,
  });

  let variantPlans: VariantPlan[];
  try {
    const llmResult = await llmClient.complete({
      messages: [
        {
          role: 'user',
          content: buildDiversificationPrompt({ productTitle, productCategory, targetAudience, campaignGoal, bundleSize }),
        },
      ],
      responseFormat: 'json_object',
      maxTokens: 1024,
      temperature: 0.9,
    });
    const parsed = JSON.parse(llmResult.content) as { variants?: VariantPlan[] };
    variantPlans = (parsed.variants ?? []).slice(0, bundleSize);
  } catch {
    // Fallback: build deterministic plans without LLM
    variantPlans = [
      { hookType: 'problem-solution', style: 'commercial', tone: 'urgent', promptFocus: '功能演示', creativeAngle: 'Show the problem first, then reveal the product as the solution.' },
      { hookType: 'social-proof', style: 'cinematic', tone: 'emotional', promptFocus: '用户见证', creativeAngle: 'Open with a compelling testimonial and cinematic product shots.' },
      { hookType: 'curiosity-gap', style: 'tech', tone: 'informative', promptFocus: '产品细节', creativeAngle: "Start with an intriguing question about the product's unique feature." },
      { hookType: 'lifestyle-appeal', style: 'luxury', tone: 'friendly', promptFocus: '使用场景', creativeAngle: 'Place the product in an aspirational lifestyle context.' },
      { hookType: 'before-after', style: 'documentary', tone: 'authoritative', promptFocus: '促销转化', creativeAngle: 'Contrast before/after results with a strong CTA.' },
    ].slice(0, bundleSize);
  }

  // Pad if LLM returned fewer variants than requested
  while (variantPlans.length < bundleSize) {
    const idx = variantPlans.length;
    variantPlans.push({
      hookType: ['problem-solution', 'social-proof', 'curiosity-gap'][idx % 3] ?? 'problem-solution',
      style: ['commercial', 'cinematic', 'tech'][idx % 3] ?? 'commercial',
      tone: ['urgent', 'friendly', 'emotional'][idx % 3] ?? 'friendly',
      promptFocus: '品牌故事',
      creativeAngle: 'Brand storytelling variant.',
    });
  }

  // Step 2: Create script records + background generation
  const bundleId = randomUUID();
  const now = Date.now();
  const variants: BundleVariant[] = [];

  for (const plan of variantPlans) {
    const scriptId = randomUUID();
    const enrichedPrompt =
      `[Cold-Start Variant — ${plan.hookType} × ${plan.style} × ${plan.tone}]\n` +
      `Product: ${productTitle} | Category: ${productCategory}\n` +
      `Campaign goal: ${campaignGoal}\n` +
      `Target audience: ${targetAudience}\n` +
      `Creative focus: ${plan.promptFocus}\n` +
      `Creative angle: ${plan.creativeAngle}`;

    await db.insert(scripts).values({
      id: scriptId,
      projectId: body.projectId,
      prompt: enrichedPrompt,
      productTitle,
      productCategory,
      tone: plan.tone,
      stylePreset: asStylePreset(plan.style),
      targetAudience,
      durationTarget: 15,
      status: 'generating',
      createdAt: now,
      updatedAt: now,
    });

    variants.push({ ...plan, scriptId, status: 'generating' });

    // Background generation (one per variant)
    const planSnapshot = { ...plan };
    const scriptIdSnapshot = scriptId;
    const correlationId = getCorrelationId(c);
    setImmediate(async () => {
      try {
        const runtime = new WorkflowRuntime(resolveLLMConfig(), createProductionRenderDeps());
        const result = await runtime.generateFromPrompt(enrichedPrompt, {
          sceneCount: 3,
          durationTarget: 15,
          stylePreset: asStylePreset(planSnapshot.style),
          tone: planSnapshot.tone,
          productCategory,
          targetAudience,
        }, correlationId);

        const newStatus = result.state.status === 'completed' ? 'completed' : 'failed';
        await db.update(scripts).set({
          status: newStatus,
          scriptJson: result.script ? JSON.stringify(result.script) : null,
          storyboardJson: result.storyboard ? JSON.stringify(result.storyboard) : null,
          compositionsJson: result.sceneCompositions.length > 0 ? JSON.stringify(result.sceneCompositions) : null,
          updatedAt: Date.now(),
        }).where(eq(scripts.id, scriptIdSnapshot));

        metrics.inc('cold_start_variant_completed');
      } catch {
        // DB update in error path — non-fatal if it also fails
        await db.update(scripts).set({ status: 'failed', updatedAt: Date.now() })
          .where(eq(scripts.id, scriptIdSnapshot))
          .catch(() => {});
        metrics.inc('cold_start_variant_failed');
      }
    });
  }

  // Step 3: Persist bundle
  const tenant = c.get('tenant');
  await db.insert(coldStartBundles).values({
    id: bundleId,
    tenantId: tenant?.id ?? '',
    projectId: body.projectId,
    campaignGoal,
    productTitle,
    productCategory,
    targetAudience,
    bundleSize,
    variantsJson: JSON.stringify(variants),
    status: 'generating',
    createdAt: now,
  });

  metrics.inc('cold_start_bundles_created');

  return c.json({ bundleId, variants, status: 'generating' }, 202);
});

// ── GET /api/cold-start/bundle/:id ───────────────────────────

coldStartRoute.get('/bundle/:id', async (c) => {
  const { id } = c.req.param();

  const [bundle] = await db
    .select()
    .from(coldStartBundles)
    .where(eq(coldStartBundles.id, id))
    .limit(1);

  if (!bundle) return c.json({ error: 'Bundle not found' }, 404);

  const storedVariants = JSON.parse(bundle.variantsJson) as BundleVariant[];

  // Hydrate current statuses from scripts table
  const enriched: BundleVariant[] = await Promise.all(
    storedVariants.map(async (v) => {
      const [rec] = await db
        .select({ status: scripts.status })
        .from(scripts)
        .where(eq(scripts.id, v.scriptId))
        .limit(1);
      return { ...v, status: (rec?.status ?? v.status) as BundleVariant['status'] };
    }),
  );

  // Compute bundle-level status
  const allDone = enriched.every((v) => v.status === 'completed' || v.status === 'failed');
  const anyCompleted = enriched.some((v) => v.status === 'completed');
  const bundleStatus = allDone ? (anyCompleted ? 'ready' : 'generating') : (anyCompleted ? 'partial' : 'generating');

  return c.json({
    bundleId: id,
    campaignGoal: bundle.campaignGoal,
    productTitle: bundle.productTitle,
    productCategory: bundle.productCategory,
    targetAudience: bundle.targetAudience,
    variants: enriched,
    status: bundleStatus,
    createdAt: bundle.createdAt,
  });
});
