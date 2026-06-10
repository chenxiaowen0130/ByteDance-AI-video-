import type { AssetMetadata } from '@/lib/api';

/**
 * Asset Runtime — manages local assets (drag-and-drop, blob URLs, fingerprint).
 * Also tracks server-upload state and enriched metadata from Volcengine Understanding.
 */
export interface StudioAsset {
  id: string;
  name: string;
  blobUrl: string;
  /** Server-persisted public URL (e.g. /output/uploads/xxx.jpg) — set after upload */
  publicUrl?: string;
  /** Server-side asset ID — set after successful upload */
  serverId?: string;
  mimeType: string;
  fileSize: number;
  category: 'video' | 'image' | 'audio' | 'unknown';
  fingerprint: string;
  addedAt: number;
  /** Upload lifecycle state */
  uploadState: 'local' | 'uploading' | 'uploaded' | 'error';
  /** Enriched metadata from Volcengine image understanding */
  metadata?: AssetMetadata;
}

function mimeToCategory(mime: string): StudioAsset['category'] {
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  return 'unknown';
}

function simpleFingerprint(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    hash = ((hash << 5) - hash) + content.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Asset Runtime — supports drag-and-drop file upload, blob URL management,
 * and category detection.
 */
export class AssetRuntime {
  private assets: Map<string, StudioAsset> = new Map();
  private listeners = new Set<() => void>();

  get allAssets(): StudioAsset[] {
    return Array.from(this.assets.values());
  }

  getAsset(id: string): StudioAsset | undefined {
    return this.assets.get(id);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Processes a dropped file and registers it as a studio asset.
   */
  async addFile(file: File): Promise<StudioAsset> {
    const blobUrl = URL.createObjectURL(file);
    const arrayBuffer = await file.slice(0, 4096).arrayBuffer();
    const content = new Uint8Array(arrayBuffer).toString();
    const fingerprint = simpleFingerprint(content);

    // Check for duplicates
    for (const existing of this.assets.values()) {
      if (existing.fingerprint === fingerprint) {
        URL.revokeObjectURL(blobUrl);
        return existing;
      }
    }

    const asset: StudioAsset = {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      blobUrl,
      mimeType: file.type,
      fileSize: file.size,
      category: mimeToCategory(file.type),
      fingerprint,
      addedAt: Date.now(),
      uploadState: 'local',
    };

    this.assets.set(asset.id, asset);
    this.notify();
    return asset;
  }

  /**
   * Registers a server-hosted asset into local runtime without downloading file bytes.
   */
  registerServerAsset(input: {
    serverId: string;
    name: string;
    mimeType: string;
    fileSize: number;
    publicUrl: string;
    metadata?: AssetMetadata;
  }): StudioAsset {
    for (const existing of this.assets.values()) {
      if (existing.serverId === input.serverId) {
        return existing;
      }
    }

    const asset: StudioAsset = {
      id: `server-${input.serverId}`,
      name: input.name,
      blobUrl: input.publicUrl,
      publicUrl: input.publicUrl,
      serverId: input.serverId,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      category: mimeToCategory(input.mimeType),
      fingerprint: `server:${input.serverId}`,
      addedAt: Date.now(),
      uploadState: 'uploaded',
      metadata: input.metadata,
    };

    this.assets.set(asset.id, asset);
    this.notify();
    return asset;
  }

  /**
   * Updates fields on an existing asset (e.g. after server upload completes).
   */
  updateAsset(id: string, patch: Partial<StudioAsset>): void {
    const existing = this.assets.get(id);
    if (existing) {
      this.assets.set(id, { ...existing, ...patch });
      this.notify();
    }
  }

  /**
   * Removes an asset and revokes its blob URL.
   */
  removeAsset(id: string): void {
    const asset = this.assets.get(id);
    if (asset) {
      if (asset.blobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(asset.blobUrl);
      }
      this.assets.delete(id);
      this.notify();
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try { listener(); } catch { /* swallow */ }
    }
  }
}

export const assetRuntime = new AssetRuntime();
