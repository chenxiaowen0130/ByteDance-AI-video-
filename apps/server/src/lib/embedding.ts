/**
 * Embedding service with dual path:
 * 1) Real embedding via OpenAI-compatible /embeddings endpoint when API key is present.
 * 2) Deterministic local fallback when no key is configured or remote call fails.
 */

const FALLBACK_EMBEDDING_DIM = 64;
let remoteEmbeddingUnavailableLogged = false;

interface EmbeddingProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

function trimTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

function resolveEmbeddingProviderConfig(): EmbeddingProviderConfig | null {
  const explicitApiKey = process.env.EMBEDDING_API_KEY ?? '';
  const explicitBaseUrl = process.env.EMBEDDING_BASE_URL ?? '';
  const explicitModel = process.env.EMBEDDING_MODEL ?? '';

  const openaiApiKey = process.env.OPENAI_API_KEY ?? '';
  const volcApiKey = process.env.VOLC_API_KEY ?? '';

  const apiKey = explicitApiKey || openaiApiKey || volcApiKey;
  if (!apiKey) return null;

  const baseUrl = explicitBaseUrl || (openaiApiKey ? 'https://api.openai.com/v1' : 'https://ark.cn-beijing.volces.com/api/v3');
  const model = explicitModel || 'text-embedding-3-small';

  return {
    apiKey,
    baseUrl: trimTrailingSlash(baseUrl),
    model,
  };
}

function normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((acc, value) => acc + value * value, 0));
  if (norm === 0) return vec;
  return vec.map((value) => value / norm);
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function hashToken(token: string): number {
  let hash = 0;
  for (let i = 0; i < token.length; i++) {
    hash = ((hash << 5) - hash) + token.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export async function embedText(input: string): Promise<number[]> {
  const remote = await embedTextRemote(input);
  if (remote && remote.length > 0) {
    return normalize(remote);
  }

  return embedTextFallback(input);
}

async function embedTextRemote(input: string): Promise<number[] | null> {
  const config = resolveEmbeddingProviderConfig();
  if (!config) return null;

  try {
    const response = await fetch(`${config.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        input,
      }),
    });

    if (!response.ok) {
      if (!remoteEmbeddingUnavailableLogged) {
        console.warn('[Embedding] Remote embedding unavailable, fallback enabled:', response.status);
        remoteEmbeddingUnavailableLogged = true;
      }
      return null;
    }

    const payload = (await response.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const vector = payload.data?.[0]?.embedding;
    if (!Array.isArray(vector)) return null;

    return vector.filter((value) => Number.isFinite(value));
  } catch (err) {
    if (!remoteEmbeddingUnavailableLogged) {
      console.warn('[Embedding] Remote embedding request failed, fallback enabled:', err);
      remoteEmbeddingUnavailableLogged = true;
    }
    return null;
  }
}

function embedTextFallback(input: string): number[] {
  const tokens = tokenize(input);
  const vec = new Array<number>(FALLBACK_EMBEDDING_DIM).fill(0);

  if (tokens.length === 0) {
    return vec;
  }

  for (const token of tokens) {
    const h = hashToken(token);
    const index = h % FALLBACK_EMBEDDING_DIM;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[index] += sign * (1 + (h % 7) / 10);
  }

  return normalize(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let an = 0;
  let bn = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    an += av * av;
    bn += bv * bv;
  }
  if (an === 0 || bn === 0) return 0;
  return dot / (Math.sqrt(an) * Math.sqrt(bn));
}

export function parseEmbedding(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as number[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v) => Number.isFinite(v));
  } catch {
    return [];
  }
}

export function buildAssetEmbeddingText(input: {
  fileName: string;
  description?: string;
  category?: string;
  tags?: string[];
}): string {
  return [
    input.fileName,
    input.category ?? '',
    input.description ?? '',
    ...(input.tags ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}
