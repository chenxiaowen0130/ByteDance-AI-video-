import fs from 'fs';
import path from 'path';
import type { Readable } from 'stream';
import type { StorageAdapter } from './adapter';

/**
 * Local filesystem storage adapter — suitable for development and
 * single-node deployments where a shared volume is mounted by server + worker.
 *
 * Files are written to `baseDir` and exposed at `basePublicPath/<key>`.
 */
export class LocalStorageAdapter implements StorageAdapter {
  constructor(
    private readonly baseDir: string,
    private readonly basePublicPath: string,
  ) {
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
  }

  async upload(key: string, data: Buffer | Uint8Array | Readable, _contentType: string): Promise<string> {
    const filePath = path.join(this.baseDir, key);
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (Buffer.isBuffer(data) || data instanceof Uint8Array) {
      await fs.promises.writeFile(filePath, data);
    } else {
      // Stream
      await new Promise<void>((resolve, reject) => {
        const out = fs.createWriteStream(filePath);
        (data as Readable).pipe(out);
        out.on('finish', resolve);
        out.on('error', reject);
        (data as Readable).on('error', reject);
      });
    }

    return `${this.basePublicPath}/${key}`;
  }

  async getSignedUrl(key: string, _ttlSeconds?: number): Promise<string> {
    return `${this.basePublicPath}/${key}`;
  }

  async delete(key: string): Promise<void> {
    const filePath = path.join(this.baseDir, key);
    try {
      await fs.promises.unlink(filePath);
    } catch (err: unknown) {
      // Ignore "file not found" — treat as idempotent delete
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
}
