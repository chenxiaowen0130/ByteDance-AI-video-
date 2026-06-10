import type { Readable } from 'stream';
import type { StorageAdapter } from './adapter';

/**
 * AWS S3-compatible storage adapter (also works with MinIO, Cloudflare R2, Alibaba OSS, etc.).
 *
 * Lazily imports @aws-sdk/client-s3 to avoid hard-failing in environments
 * where the optional SDK is not installed.
 *
 * Required env vars (or constructor config):
 *   S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
 * Optional:
 *   S3_ENDPOINT   — custom endpoint for non-AWS providers (e.g. MinIO, R2)
 *   S3_PUBLIC_URL — base URL for generating public object URLs
 *                   If omitted, uses `https://<bucket>.s3.<region>.amazonaws.com`
 */
export interface S3Config {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  publicUrl?: string;
}

export class S3StorageAdapter implements StorageAdapter {
  private readonly cfg: S3Config;

  constructor(cfg?: Partial<S3Config>) {
    this.cfg = {
      bucket:          cfg?.bucket          ?? process.env.S3_BUCKET          ?? '',
      region:          cfg?.region          ?? process.env.S3_REGION          ?? 'us-east-1',
      accessKeyId:     cfg?.accessKeyId     ?? process.env.S3_ACCESS_KEY_ID   ?? '',
      secretAccessKey: cfg?.secretAccessKey ?? process.env.S3_SECRET_ACCESS_KEY ?? '',
      endpoint:        cfg?.endpoint        ?? process.env.S3_ENDPOINT,
      publicUrl:       cfg?.publicUrl       ?? process.env.S3_PUBLIC_URL,
    };
    if (!this.cfg.bucket)          throw new Error('[S3StorageAdapter] S3_BUCKET is required');
    if (!this.cfg.accessKeyId)     throw new Error('[S3StorageAdapter] S3_ACCESS_KEY_ID is required');
    if (!this.cfg.secretAccessKey) throw new Error('[S3StorageAdapter] S3_SECRET_ACCESS_KEY is required');
  }

  private async getClient() {
    let S3Client: typeof import('@aws-sdk/client-s3').S3Client;
    let PutObjectCommand: typeof import('@aws-sdk/client-s3').PutObjectCommand;
    let DeleteObjectCommand: typeof import('@aws-sdk/client-s3').DeleteObjectCommand;
    try {
      const mod = await import('@aws-sdk/client-s3');
      S3Client = mod.S3Client;
      PutObjectCommand = mod.PutObjectCommand;
      DeleteObjectCommand = mod.DeleteObjectCommand;
    } catch {
      throw new Error('[S3StorageAdapter] @aws-sdk/client-s3 is not installed. Run: pnpm add @aws-sdk/client-s3 @aws-sdk/s3-request-presigner');
    }

    const clientConfig: Record<string, unknown> = {
      region: this.cfg.region,
      credentials: {
        accessKeyId: this.cfg.accessKeyId,
        secretAccessKey: this.cfg.secretAccessKey,
      },
    };
    if (this.cfg.endpoint) {
      clientConfig.endpoint = this.cfg.endpoint;
      clientConfig.forcePathStyle = true; // required for MinIO / custom endpoints
    }

    return { client: new S3Client(clientConfig as ConstructorParameters<typeof S3Client>[0] & {}), PutObjectCommand, DeleteObjectCommand };
  }

  private objectUrl(key: string): string {
    if (this.cfg.publicUrl) return `${this.cfg.publicUrl.replace(/\/$/, '')}/${key}`;
    return `https://${this.cfg.bucket}.s3.${this.cfg.region}.amazonaws.com/${key}`;
  }

  async upload(key: string, data: Buffer | Uint8Array | Readable, contentType: string): Promise<string> {
    const { client, PutObjectCommand } = await this.getClient();

    // @aws-sdk/client-s3 accepts Buffer, Uint8Array, Readable, Blob, or string
    const body = data as Buffer;

    await client.send(new PutObjectCommand({
      Bucket: this.cfg.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }));

    return this.objectUrl(key);
  }

  async getSignedUrl(key: string, ttlSeconds = 3600): Promise<string> {
    let getSignedUrl: typeof import('@aws-sdk/s3-request-presigner').getSignedUrl;
    let GetObjectCommand: typeof import('@aws-sdk/client-s3').GetObjectCommand;
    try {
      const [presigner, s3] = await Promise.all([
        import('@aws-sdk/s3-request-presigner'),
        import('@aws-sdk/client-s3'),
      ]);
      getSignedUrl = presigner.getSignedUrl;
      GetObjectCommand = s3.GetObjectCommand;
    } catch {
      // Fallback: return plain public URL if presigner not available
      return this.objectUrl(key);
    }

    const { client } = await this.getClient();
    return getSignedUrl(client as Parameters<typeof getSignedUrl>[0], new GetObjectCommand({
      Bucket: this.cfg.bucket,
      Key: key,
    }), { expiresIn: ttlSeconds });
  }

  async delete(key: string): Promise<void> {
    const { client, DeleteObjectCommand } = await this.getClient();
    await client.send(new DeleteObjectCommand({
      Bucket: this.cfg.bucket,
      Key: key,
    }));
  }
}
