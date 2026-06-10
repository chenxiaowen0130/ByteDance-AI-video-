import type {
  VolcengineConfig,
  TextToVideoParams,
  TextToVideoResult,
  VolcengineJobStatus,
  VideoGenerationParams,
} from './types';
import { createMockVideoResult, createMockTaskId } from './mock';

const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks';
const DEFAULT_MODEL = 'doubao-seedance-2-0-260128';
const POLL_INITIAL_MS = 10_000;
const MAX_POLL_ATTEMPTS = 30;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Volcengine Text-to-Video client using Ark Content Generation API (Seedance).
 */
export class TextToVideoClient {
  private apiKey: string;
  private useMock: boolean;

  constructor(config: Partial<VolcengineConfig> = {}) {
    this.apiKey = config.apiKey ?? process.env.VOLC_API_KEY ?? '';
    this.useMock = !this.apiKey;
    if (this.useMock) {
      console.log('[Volcengine/TextToVideo] No VOLC_API_KEY — using mock mode');
    }
  }

  /** Submit a text-to-video task via Ark API. Returns the task ID. */
  async submit(params: TextToVideoParams): Promise<string> {
    if (this.useMock) {
      await sleep(300);
      return createMockTaskId();
    }

    const body: VideoGenerationParams = {
      model: DEFAULT_MODEL,
      content: [{ type: 'text', text: params.prompt }],
      resolution: params.resolution ?? '720p',
      ratio: params.ratio ?? '16:9',
      duration: Math.min(Math.max(params.duration ?? 5, 4), 15),
      seed: params.seed ?? -1,
    };

    const response = await fetch(ARK_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`TextToVideo submit error ${response.status}: ${errText}`);
    }

    const data = (await response.json()) as { id?: string; error?: { message: string } };
    if (data.error) {
      throw new Error(`TextToVideo submit failed: ${data.error.message}`);
    }
    if (!data.id) {
      throw new Error('TextToVideo submit returned no task ID');
    }
    return data.id;
  }

  /**
   * Check a text-to-video task once — no polling loop.
   * Returns the current status. Callers can re-enqueue a delayed job
   * if the status is still 'queued' or 'running'.
   */
  async pollOnce(taskId: string): Promise<VolcengineJobStatus> {
    if (this.useMock || taskId.startsWith('cgt-mock-')) {
      return createMockVideoResult(taskId);
    }

    const response = await fetch(`${ARK_BASE}/${taskId}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`TextToVideo poll error ${response.status}: ${errText}`);
    }

    const data = (await response.json()) as {
      id: string;
      status: string;
      content?: { video_url?: string; last_frame_url?: string };
      error?: { message: string };
    };

    const st = data.status;
    if (st === 'succeeded') {
      return { jobId: data.id, status: 'succeeded', resultUrl: data.content?.video_url };
    }
    if (st === 'failed' || st === 'expired' || st === 'cancelled') {
      return { jobId: data.id, status: 'failed', errorMessage: data.error?.message ?? `Task ${st}` };
    }
    return { jobId: data.id, status: st as VolcengineJobStatus['status'] };
  }

  /** Poll a text-to-video task until completion (blocking). */
  async poll(taskId: string): Promise<VolcengineJobStatus> {
    if (this.useMock || taskId.startsWith('cgt-mock-')) {
      return createMockVideoResult(taskId);
    }

    let wait = POLL_INITIAL_MS;

    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await sleep(wait);

      const response = await fetch(`${ARK_BASE}/${taskId}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`TextToVideo poll error ${response.status}: ${errText}`);
      }

      const data = (await response.json()) as {
        id: string;
        status: string;
        content?: { video_url?: string; last_frame_url?: string };
        error?: { message: string };
      };

      const st = data.status;
      if (st === 'succeeded') {
        return {
          jobId: data.id,
          status: 'succeeded',
          resultUrl: data.content?.video_url,
        };
      }
      if (st === 'failed' || st === 'expired' || st === 'cancelled') {
        return {
          jobId: data.id,
          status: 'failed',
          errorMessage: data.error?.message ?? `Task ${st}`,
        };
      }
      // queued or running: keep polling with exponential backoff
      wait = Math.min(wait * 2, 60_000);
    }

    return { jobId: taskId, status: 'failed', errorMessage: 'Polling timeout exceeded' };
  }

  /** Submit and wait until completion. */
  async generate(params: TextToVideoParams): Promise<TextToVideoResult> {
    const jobId = await this.submit(params);
    const result = await this.poll(jobId);
    return { jobId: result.jobId, status: result.status, videoUrl: result.resultUrl };
  }
}
