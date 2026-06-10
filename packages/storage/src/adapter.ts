import type { Readable } from 'stream';

/**
 * Minimal storage adapter interface.
 * Local (dev) and S3-compatible (prod) implementations both satisfy this shape.
 */
export interface StorageAdapter {
  /**
   * Upload a file. Returns the public URL that clients can use to download it.
   *
   * @param key      Storage key / path, e.g. `renders/abc.mp4`
   * @param data     File content — Buffer, Uint8Array, or a Node.js Readable stream
   * @param contentType  MIME type, e.g. `video/mp4`
   */
  upload(key: string, data: Buffer | Uint8Array | Readable, contentType: string): Promise<string>;

  /**
   * Generate a signed (time-limited) download URL.
   * For local adapter this is just the public URL (no signing needed).
   */
  getSignedUrl(key: string, ttlSeconds?: number): Promise<string>;

  /** Remove a file. Resolves silently if the key doesn't exist. */
  delete(key: string): Promise<void>;
}
