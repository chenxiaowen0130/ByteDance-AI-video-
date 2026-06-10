import { Hono } from 'hono';
import { db, viralTemplates } from 'db';
import { eq, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { createLLMClient } from 'agent-core';
import * as metrics from '../lib/metrics';
import { resolveLLMConfig } from '../lib/llm-config';
import { sanitizePromptInput } from '../lib/sanitize-prompt';

const app = new Hono();

// ── helpers ──────────────────────────────────────────────────────────────────

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ViralDNA {
  hookType: string;
  sellingPoints: string[];
  cameraMotions: string[];
  style: string;
  narrationPattern: string;
  sceneBreakdown: Array<{ description: string; durationEstimate: number }>;
  estimatedDuration: number;
}

const DNA_PROMPT = (title: string, category: string, sourceDescription: string) => `
你是一位专业的短视频创作专家。请分析以下爆款视频，提取其"创作 DNA"。

视频标题：${title}
分类：${category}
视频描述 / 观察：
${sourceDescription}

请以 JSON 格式返回分析结果，必须包含以下字段：
{
  "hookType": "Hook 手法类型，如：problem-solution | curiosity-gap | social-proof | transformation | lifestyle-appeal | before-after",
  "sellingPoints": ["卖点1", "卖点2", "卖点3"],
  "cameraMotions": ["镜头运动1", "镜头运动2"],
  "style": "视频风格，如：energetic-social | cinematic | lifestyle | ugc | luxury | tutorial",
  "narrationPattern": "叙事结构，如：问题→解决→行动 / 开门见山→好处→信任背书→CTA",
  "sceneBreakdown": [
    { "description": "场景描述", "durationEstimate": 秒数 }
  ],
  "estimatedDuration": 总时长秒数
}
只返回 JSON，不要其他文字。`;

async function extractDNA(
  title: string,
  category: string,
  sourceDescription: string,
): Promise<ViralDNA> {
  const cfg = resolveLLMConfig();
  const llm = createLLMClient({
    provider: cfg.provider,
    apiKey: cfg.apiKey ?? '',
    modelName: 'default',
    baseUrl: '',
    maxTokens: 800,
    temperature: 0.4,
  });

  const response = await llm.complete({
    messages: [
      { role: 'system', content: '你是短视频爆款创作分析专家，只返回 JSON。' },
      { role: 'user', content: DNA_PROMPT(title, category, sourceDescription) },
    ],
    temperature: 0.4,
    maxTokens: 800,
    responseFormat: 'json_object',
  });

  const parsed = parseJsonSafe<Partial<ViralDNA>>(response.content, {});

  return {
    hookType: parsed.hookType ?? 'curiosity-gap',
    sellingPoints: parsed.sellingPoints ?? [],
    cameraMotions: parsed.cameraMotions ?? [],
    style: parsed.style ?? 'commercial',
    narrationPattern: parsed.narrationPattern ?? '',
    sceneBreakdown: parsed.sceneBreakdown ?? [],
    estimatedDuration: parsed.estimatedDuration ?? 15,
  };
}

// ── POST /api/viral/analyze ───────────────────────────────────────────────────

app.post('/analyze', async (c) => {
  metrics.inc('viral_analyze_requests');

  let body: {
    title?: string;
    category?: string;
    sourceDescription?: string;
    sourceUrl?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const { title: rawTitle, category: rawCategory = 'generic', sourceDescription: rawDesc, sourceUrl } = body;

  const title             = sanitizePromptInput(rawTitle ?? '', 200);
  const category          = sanitizePromptInput(rawCategory, 100);
  const sourceDescription = sanitizePromptInput(rawDesc   ?? '', 1000);

  if (!title) {
    return c.json({ error: 'title is required' }, 400);
  }
  if (!sourceDescription) {
    return c.json({ error: 'sourceDescription is required' }, 400);
  }

  try {
    const dna = await extractDNA(title, category, sourceDescription);

    const row = {
      id: randomUUID(),
      title,
      category,
      sourceDescription,
      sourceUrl: sourceUrl ?? null,
      hookType: dna.hookType,
      sellingPoints: JSON.stringify(dna.sellingPoints),
      cameraMotions: JSON.stringify(dna.cameraMotions),
      style: dna.style,
      narrationPattern: dna.narrationPattern,
      sceneBreakdown: JSON.stringify(dna.sceneBreakdown),
      estimatedDuration: dna.estimatedDuration,
    };

    await db.insert(viralTemplates).values(row);
    metrics.inc('viral_analyze_success');

    return c.json({ template: row }, 201);
  } catch (err) {
    metrics.inc('viral_analyze_errors');
    const message = err instanceof Error ? err.message : 'Unknown error';
    return c.json({ error: message }, 500);
  }
});

// ── GET /api/viral/templates ─────────────────────────────────────────────────

app.get('/templates', async (c) => {
  const category = c.req.query('category');
  const limit = Math.min(parseInt(c.req.query('limit') ?? '50', 10), 100);

  try {
    let rows;
    if (category) {
      rows = await db
        .select()
        .from(viralTemplates)
        .where(eq(viralTemplates.category, category))
        .orderBy(desc(viralTemplates.createdAt))
        .limit(limit);
    } else {
      rows = await db
        .select()
        .from(viralTemplates)
        .orderBy(desc(viralTemplates.createdAt))
        .limit(limit);
    }
    return c.json({ templates: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return c.json({ error: message }, 500);
  }
});

// ── GET /api/viral/templates/:id ─────────────────────────────────────────────

app.get('/templates/:id', async (c) => {
  const id = c.req.param('id');
  try {
    const rows = await db
      .select()
      .from(viralTemplates)
      .where(eq(viralTemplates.id, id))
      .limit(1);
    if (!rows.length) return c.json({ error: 'Not found' }, 404);
    return c.json({ template: rows[0] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return c.json({ error: message }, 500);
  }
});

export { app as viralRoute };
