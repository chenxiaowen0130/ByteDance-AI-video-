import type { VolcengineConfig, TTSParams, TTSResult } from './types';

const TTS_BASE_URL = 'https://openspeech.bytedance.com/api/v1/tts';

export class TTSClient {
  private config: VolcengineConfig;
  private useMock: boolean;
  private appId: string;

  constructor(config: Partial<VolcengineConfig> & { appId?: string } = {}) {
    this.config = {
      accessKeyId: config.accessKeyId ?? process.env.VOLC_ACCESS_KEY_ID ?? '',
      secretAccessKey: config.secretAccessKey ?? process.env.VOLC_SECRET_ACCESS_KEY ?? '',
    };
    this.appId = config.appId ?? process.env.VOLC_TTS_APP_ID ?? '';
    this.useMock = !this.config.accessKeyId || !this.appId;
    if (this.useMock) {
      console.log('[Volcengine/TTS] No credentials — using mock mode');
    }
  }

  async synthesize(params: TTSParams): Promise<TTSResult> {
    if (this.useMock) {
      // Return empty silent audio placeholder in mock mode
      return {
        audioData: '',
        encoding: params.encoding ?? 'mp3',
        durationMs: Math.ceil(params.text.length * 100), // rough estimate
      };
    }

    const body = {
      app: { appid: this.appId, token: this.config.secretAccessKey, cluster: 'volcano_tts' },
      user: { uid: 'aigc-user' },
      audio: {
        voice_type: params.voiceType ?? 'zh_female_shuangkuaisisi',
        encoding: params.encoding ?? 'mp3',
        speed_ratio: params.speedRatio ?? 1.0,
        volume_ratio: params.volumeRatio ?? 1.0,
        pitch_ratio: params.pitchRatio ?? 1.0,
      },
      request: {
        reqid: `tts-${Date.now()}`,
        text: params.text,
        text_type: 'plain',
        operation: 'query',
      },
    };

    const response = await fetch(TTS_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer; ${this.config.secretAccessKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`Volcengine TTS error ${response.status}: ${await response.text()}`);
    }

    const data = (await response.json()) as {
      code: number;
      data?: string; // base64 audio
      message?: string;
    };

    if (data.code !== 3000) {
      throw new Error(`Volcengine TTS failed: ${data.message}`);
    }

    return {
      audioData: data.data ?? '',
      encoding: params.encoding ?? 'mp3',
      durationMs: Math.ceil(params.text.length * 100),
    };
  }
}
