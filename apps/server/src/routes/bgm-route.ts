import { Hono } from 'hono';
import { db, bgmAssignments, scripts } from 'db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import * as metrics from '../lib/metrics';

export const bgmRoute = new Hono();

// ── Static BGM Library ────────────────────────────────────────
// In production this would be backed by a music API (e.g. Epidemic Sound, Pixabay Music)

export interface BgmTrack {
  id: string;
  title: string;
  artist: string;
  mood: 'energetic' | 'calm' | 'emotional' | 'professional' | 'playful' | 'cinematic';
  genre: string;
  bpm: number;
  durationSec: number;
  tags: string[];
  compatibleStyles: string[];   // matches StylePreset values
  compatibleTones: string[];    // matches script tone values
  previewUrl: string;           // empty in mock — would be CDN URL in production
}

const BGM_LIBRARY: BgmTrack[] = [
  {
    id: 'bgm-energetic-01',
    title: '爆款节拍',
    artist: 'Studio Beat',
    mood: 'energetic',
    genre: 'Electronic',
    bpm: 128,
    durationSec: 30,
    tags: ['upbeat', 'fast', 'product', 'launch'],
    compatibleStyles: ['commercial', 'tech'],
    compatibleTones: ['urgent', 'exciting', 'professional'],
    previewUrl: '',
  },
  {
    id: 'bgm-energetic-02',
    title: '活力冲刺',
    artist: 'Energy Lab',
    mood: 'energetic',
    genre: 'Pop',
    bpm: 138,
    durationSec: 28,
    tags: ['dynamic', 'sport', 'fast-paced'],
    compatibleStyles: ['commercial', 'anime'],
    compatibleTones: ['urgent', 'exciting'],
    previewUrl: '',
  },
  {
    id: 'bgm-calm-01',
    title: '温柔时光',
    artist: 'Soft Flow',
    mood: 'calm',
    genre: 'Ambient',
    bpm: 72,
    durationSec: 35,
    tags: ['soft', 'brand', 'elegant', 'minimal'],
    compatibleStyles: ['luxury', 'cinematic'],
    compatibleTones: ['friendly', 'emotional', 'professional'],
    previewUrl: '',
  },
  {
    id: 'bgm-calm-02',
    title: '晨光微露',
    artist: 'Dawn Studio',
    mood: 'calm',
    genre: 'Acoustic',
    bpm: 68,
    durationSec: 32,
    tags: ['acoustic', 'natural', 'morning', 'light'],
    compatibleStyles: ['documentary', 'cinematic'],
    compatibleTones: ['friendly', 'emotional'],
    previewUrl: '',
  },
  {
    id: 'bgm-emotional-01',
    title: '心动瞬间',
    artist: 'Emotion Works',
    mood: 'emotional',
    genre: 'Orchestral',
    bpm: 84,
    durationSec: 33,
    tags: ['touching', 'heartwarming', 'story', 'testimonial'],
    compatibleStyles: ['cinematic', 'documentary'],
    compatibleTones: ['emotional', 'authoritative'],
    previewUrl: '',
  },
  {
    id: 'bgm-emotional-02',
    title: '岁月留声',
    artist: 'Memory Sound',
    mood: 'emotional',
    genre: 'Piano',
    bpm: 76,
    durationSec: 31,
    tags: ['piano', 'nostalgic', 'slow', 'before-after'],
    compatibleStyles: ['documentary', 'cinematic'],
    compatibleTones: ['emotional', 'authoritative'],
    previewUrl: '',
  },
  {
    id: 'bgm-professional-01',
    title: '商务精英',
    artist: 'Corporate Mix',
    mood: 'professional',
    genre: 'Corporate',
    bpm: 96,
    durationSec: 29,
    tags: ['business', 'clean', 'trust', 'b2b'],
    compatibleStyles: ['commercial', 'tech'],
    compatibleTones: ['professional', 'informative', 'authoritative'],
    previewUrl: '',
  },
  {
    id: 'bgm-professional-02',
    title: '未来科技',
    artist: 'Tech Horizon',
    mood: 'professional',
    genre: 'Electronic',
    bpm: 110,
    durationSec: 27,
    tags: ['tech', 'modern', 'digital', 'innovation'],
    compatibleStyles: ['tech', 'commercial'],
    compatibleTones: ['informative', 'professional'],
    previewUrl: '',
  },
  {
    id: 'bgm-playful-01',
    title: '趣味玩耍',
    artist: 'Fun Factory',
    mood: 'playful',
    genre: 'Pop',
    bpm: 118,
    durationSec: 26,
    tags: ['fun', 'kids', 'colorful', 'lifestyle'],
    compatibleStyles: ['anime', 'commercial'],
    compatibleTones: ['friendly', 'exciting'],
    previewUrl: '',
  },
  {
    id: 'bgm-playful-02',
    title: '夏日气泡',
    artist: 'Summer Pop',
    mood: 'playful',
    genre: 'Ukulele Pop',
    bpm: 104,
    durationSec: 30,
    tags: ['summer', 'beach', 'casual', 'lifestyle'],
    compatibleStyles: ['commercial', 'anime'],
    compatibleTones: ['friendly', 'exciting'],
    previewUrl: '',
  },
  {
    id: 'bgm-cinematic-01',
    title: '史诗序章',
    artist: 'Epic Score',
    mood: 'cinematic',
    genre: 'Epic Orchestral',
    bpm: 88,
    durationSec: 38,
    tags: ['epic', 'grand', 'launch', 'product-reveal'],
    compatibleStyles: ['cinematic', 'luxury'],
    compatibleTones: ['authoritative', 'professional', 'emotional'],
    previewUrl: '',
  },
  {
    id: 'bgm-cinematic-02',
    title: '奢华时刻',
    artist: 'Luxe Sound',
    mood: 'cinematic',
    genre: 'Cinematic Jazz',
    bpm: 80,
    durationSec: 36,
    tags: ['luxury', 'high-end', 'fashion', 'jewelry'],
    compatibleStyles: ['luxury', 'cinematic'],
    compatibleTones: ['professional', 'emotional'],
    previewUrl: '',
  },
];

// ── Helpers ───────────────────────────────────────────────────

function suggestTracks(tone?: string, style?: string, limit = 5): BgmTrack[] {
  const scored = BGM_LIBRARY.map((track) => {
    let score = 0;
    if (tone && track.compatibleTones.includes(tone)) score += 3;
    if (style && track.compatibleStyles.includes(style)) score += 2;
    return { track, score };
  });
  scored.sort((a, b) => b.score - a.score || Math.random() - 0.5);
  return scored.slice(0, limit).map((x) => x.track);
}

// ── GET /api/bgm/library ──────────────────────────────────────

bgmRoute.get('/library', (c) => {
  const mood = c.req.query('mood');
  const filtered = mood
    ? BGM_LIBRARY.filter((t) => t.mood === mood)
    : BGM_LIBRARY;
  return c.json({ tracks: filtered, total: filtered.length });
});

// ── GET /api/bgm/suggest ──────────────────────────────────────

bgmRoute.get('/suggest', async (c) => {
  const tone  = c.req.query('tone')  ?? '';
  const style = c.req.query('style') ?? '';
  const limitRaw = parseInt(c.req.query('limit') ?? '5', 10);
  const limit = Math.max(1, Math.min(10, limitRaw));

  // If scriptId is provided, use script metadata for better suggestion
  const scriptId = c.req.query('scriptId');
  let effectiveTone = tone;
  let effectiveStyle = style;

  if (scriptId) {
    const [row] = await db.select().from(scripts).where(eq(scripts.id, scriptId));
    if (row) {
      effectiveTone = effectiveTone || row.tone;
      effectiveStyle = effectiveStyle || row.stylePreset;
    }
  }

  const tracks = suggestTracks(effectiveTone, effectiveStyle, limit);
  return c.json({ tracks, tone: effectiveTone, style: effectiveStyle });
});

// ── POST /api/bgm/assign ──────────────────────────────────────

bgmRoute.post('/assign', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid body' }, 400);

  const { scriptId, trackId, volume, fadeIn, fadeOut } = body as {
    scriptId?: string;
    trackId?: string;
    volume?: number;
    fadeIn?: number;
    fadeOut?: number;
  };

  if (!scriptId || typeof scriptId !== 'string') return c.json({ error: 'scriptId required' }, 400);
  if (!trackId  || typeof trackId  !== 'string') return c.json({ error: 'trackId required' }, 400);

  // Validate trackId against library
  const track = BGM_LIBRARY.find((t) => t.id === trackId);
  if (!track) return c.json({ error: `Unknown trackId: ${trackId}` }, 400);

  const safeVolume  = Math.max(0, Math.min(1, Number(volume)  || 0.35));
  const safeFadeIn  = Math.max(0, Math.min(10, Number(fadeIn)  || 2));
  const safeFadeOut = Math.max(0, Math.min(10, Number(fadeOut) || 3));

  // Verify script exists
  const [scriptRow] = await db.select().from(scripts).where(eq(scripts.id, scriptId));
  if (!scriptRow) return c.json({ error: 'Script not found' }, 404);

  // Upsert assignment (unique constraint on script_id)
  const existing = await db
    .select()
    .from(bgmAssignments)
    .where(eq(bgmAssignments.scriptId, scriptId));

  if (existing.length > 0) {
    await db
      .update(bgmAssignments)
      .set({ trackId, volume: safeVolume, fadeIn: safeFadeIn, fadeOut: safeFadeOut, updatedAt: Date.now() })
      .where(eq(bgmAssignments.scriptId, scriptId));
  } else {
    const tenant = c.get('tenant');
    await db.insert(bgmAssignments).values({
      id: randomUUID(),
      tenantId: tenant?.id ?? '',
      scriptId,
      trackId,
      volume: safeVolume,
      fadeIn: safeFadeIn,
      fadeOut: safeFadeOut,
    });
  }

  metrics.inc('bgm_assignments_total');
  return c.json({ scriptId, trackId, track, volume: safeVolume, fadeIn: safeFadeIn, fadeOut: safeFadeOut });
});

// ── GET /api/bgm/assignment/:scriptId ─────────────────────────

bgmRoute.get('/assignment/:scriptId', async (c) => {
  const { scriptId } = c.req.param();
  const rows = await db
    .select()
    .from(bgmAssignments)
    .where(eq(bgmAssignments.scriptId, scriptId));

  if (rows.length === 0) return c.json({ error: 'No BGM assignment found' }, 404);

  const row = rows[0]!;
  const track = BGM_LIBRARY.find((t) => t.id === row.trackId) ?? null;
  return c.json({ scriptId: row.scriptId, trackId: row.trackId, track, volume: row.volume, fadeIn: row.fadeIn, fadeOut: row.fadeOut, updatedAt: row.updatedAt });
});
