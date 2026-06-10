/**
 * Storage provider interface — abstracts file system vs. object storage (S3/R2).
 *
 * Route handlers use this interface instead of fs.writeFileSync directly,
 * making it possible to swap local disk for cloud storage without touching
 * application code.
 */

export interface StorageProvider {
  /** Store data and return a public-facing URL */
  put(key: string, data: Buffer, metadata?: { contentType?: string }): Promise<{ url: string }>;

  /** Retrieve data by key */
  get(key: string): Promise<Buffer>;

  /** Delete by key */
  delete(key: string): Promise<void>;

  /** Return the public URL for a key (without verifying existence) */
  getPublicUrl(key: string): string;
}
