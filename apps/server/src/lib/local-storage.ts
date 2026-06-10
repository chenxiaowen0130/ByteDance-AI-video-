import fs from 'fs/promises';
import path from 'path';
import type { StorageProvider } from 'shared';
import { envConfig } from './env-config';
import { logger } from './logger';

export class LocalStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir ?? envConfig.outputDir;
    fs.mkdir(this.baseDir, { recursive: true }).catch((err) => {
      logger.error({ err }, 'Failed to create storage base directory');
    });
  }

  async put(key: string, data: Buffer, _metadata?: { contentType?: string }): Promise<{ url: string }> {
    const filePath = path.join(this.baseDir, key);
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(filePath, data);
    return { url: `/output/${key}` };
  }

  async get(key: string): Promise<Buffer> {
    const filePath = path.join(this.baseDir, key);
    return fs.readFile(filePath);
  }

  async delete(key: string): Promise<void> {
    const filePath = path.join(this.baseDir, key);
    try {
      await fs.unlink(filePath);
    } catch (err: unknown) {
      const e = err as NodeJS.ErrnoException;
      if (e.code !== 'ENOENT') throw err;
    }
  }

  getPublicUrl(key: string): string {
    return `/output/${key}`;
  }
}

let _storage: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (!_storage) {
    const provider = process.env.STORAGE_PROVIDER ?? 'local';
    if (provider === 'local') {
      _storage = new LocalStorageProvider();
    } else {
      throw new Error(`Unknown STORAGE_PROVIDER: ${provider}`);
    }
  }
  return _storage;
}
