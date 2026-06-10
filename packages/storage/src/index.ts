/**
 * Storage adapter factory.
 *
 * Returns an S3StorageAdapter when S3_BUCKET is configured,
 * otherwise falls back to LocalStorageAdapter (dev / single-node).
 */
import path from 'path';
import { LocalStorageAdapter } from './local-adapter';
import { S3StorageAdapter } from './s3-adapter';

export type { StorageAdapter } from './adapter';
export { LocalStorageAdapter } from './local-adapter';
export { S3StorageAdapter } from './s3-adapter';

/** Base directory for local output files (renders + uploads). */
const OUTPUT_BASE = process.env.OUTPUT_DIR ?? path.join(process.cwd(), 'data', 'output');

/**
 * Creates the appropriate storage adapter based on environment configuration.
 *
 * @param subdir  Sub-directory within the output directory, e.g. `renders` or `uploads`.
 *                Used by the LocalStorageAdapter. Ignored by the S3Adapter (keys include the subdir).
 */
export function createStorageAdapter(subdir: 'renders' | 'uploads' = 'renders'): InstanceType<typeof LocalStorageAdapter | typeof S3StorageAdapter> {
  if (process.env.S3_BUCKET) {
    return new S3StorageAdapter();
  }
  const localDir = path.join(OUTPUT_BASE, subdir);
  return new LocalStorageAdapter(localDir, `/output/${subdir}`);
}
