// ── Volcengine API Types ──────────────────────────────────────

export interface VolcengineConfig {
  accessKeyId: string;
  secretAccessKey: string;
  apiKey?: string;
  region?: string;
}

export interface VolcengineJobStatus {
  jobId: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  resultUrl?: string;
  errorMessage?: string;
}

// ── Text-to-Image ────────────────────────────────────────────

export interface TextToImageParams {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  seed?: number;
  /** Model ID, e.g. 'general_v2.0_L' */
  modelVersion?: string;
}

export interface TextToImageResult {
  jobId: string;
  status: VolcengineJobStatus['status'];
  imageUrl?: string;
  base64Image?: string;
}

// ── Ark Content Generation (Seedance) ────────────────────────

export type VideoContentItem =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string }; role?: 'first_frame' | 'last_frame' | 'reference_image' }
  | { type: 'video_url'; video_url: { url: string }; role?: 'reference_video' }
  | { type: 'audio_url'; audio_url: { url: string }; role?: 'reference_audio' };

export interface VideoGenerationParams {
  /** Model ID, e.g. 'doubao-seedance-2-0-260128' */
  model?: string;
  /** Content array: text prompts + optional reference images/videos/audio */
  content: VideoContentItem[];
  /** Resolution: '480p' | '720p' | '1080p' | '2K'. Default '720p'. */
  resolution?: '480p' | '720p' | '1080p' | '2K';
  /** Aspect ratio. Default '16:9'. */
  ratio?: '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16' | 'adaptive';
  /** Duration in seconds, 4-15. Default 5. */
  duration?: number;
  /** Random seed, -1 for random. */
  seed?: number;
  /** Whether to generate synchronized audio. */
  generate_audio?: boolean;
  /** Whether to add watermark. */
  watermark?: boolean;
  /** Whether to return the last frame image URL. */
  return_last_frame?: boolean;
  /** Webhook URL for status callback. */
  callback_url?: string;
}

export interface VideoGenerationResult {
  jobId: string;
  status: 'submitted' | 'queued' | 'running' | 'succeeded' | 'failed' | 'expired' | 'cancelled';
  videoUrl?: string;
  lastFrameUrl?: string;
  usage?: { completion_tokens: number; total_tokens: number };
  errorMessage?: string;
}

// ── Text-to-Video (backward-compatible wrapper) ──────────────

export interface TextToVideoParams {
  prompt: string;
  negativePrompt?: string;
  duration?: number;
  width?: number;
  height?: number;
  seed?: number;
  resolution?: VideoGenerationParams['resolution'];
  ratio?: VideoGenerationParams['ratio'];
  generate_audio?: boolean;
}

export interface TextToVideoResult {
  jobId: string;
  status: VolcengineJobStatus['status'];
  videoUrl?: string;
}

// ── Image-to-Video (backward-compatible wrapper) ─────────────

export interface ImageToVideoParams {
  imageUrl: string;
  prompt?: string;
  duration?: number;
  seed?: number;
  resolution?: VideoGenerationParams['resolution'];
  ratio?: VideoGenerationParams['ratio'];
}

export interface ImageToVideoResult {
  jobId: string;
  status: VolcengineJobStatus['status'];
  videoUrl?: string;
}

// ── TTS ──────────────────────────────────────────────────────

export interface TTSParams {
  text: string;
  voiceType?: string; // e.g. 'zh_female_shuangkuaisisi', 'en_male_adam'
  speedRatio?: number; // 0.5 - 2.0
  volumeRatio?: number;
  pitchRatio?: number;
  encoding?: 'mp3' | 'wav' | 'ogg_opus';
}

export interface TTSResult {
  audioData: string; // base64 encoded audio
  encoding: string;
  durationMs: number;
}

// ── Image Understanding ──────────────────────────────────────

export interface ImageUnderstandingParams {
  imageUrl: string;
  questions?: string[];
}

export interface ImageUnderstandingResult {
  description: string;
  tags: string[];
  category: string;
  colors: string[];
  objects: string[];
  mood: string;
}
