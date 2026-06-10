'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import type { StudioAsset } from '@/runtime/asset-runtime';
import { assetsApi, API_BASE, parseMetadata, type AssetSearchMeta, type ServerAsset } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────

type FilterTab = 'all' | 'image' | 'video' | 'audio';

// ── Asset Thumbnail ───────────────────────────────────────────

const AssetThumbnail: React.FC<{ asset: StudioAsset }> = ({ asset }) => {
  if (asset.category === 'image') {
    return (
      <img
        src={asset.blobUrl}
        alt={asset.name}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    );
  }
  if (asset.category === 'video') {
    return (
      <video
        src={asset.blobUrl}
        className="w-full h-full object-cover"
        muted
        preload="metadata"
        onMouseEnter={(e) => (e.currentTarget as HTMLVideoElement).play()}
        onMouseLeave={(e) => {
          const v = e.currentTarget as HTMLVideoElement;
          v.pause();
          v.currentTime = 0;
        }}
      />
    );
  }
  const icon =
    asset.category === 'audio' ? '🎵' : '📄';
  return (
    <div className="w-full h-full flex items-center justify-center text-2xl bg-studio-surface">
      {icon}
    </div>
  );
};

// ── Upload State Badge ────────────────────────────────────────

const UploadBadge: React.FC<{ state: StudioAsset['uploadState'] }> = ({ state }) => {
  if (state === 'uploading') {
    return (
      <span className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5">
        <svg className="w-3 h-3 text-white animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      </span>
    );
  }
  if (state === 'uploaded') {
    return (
      <span className="absolute top-1 right-1 bg-green-500/80 rounded-full w-2 h-2" title="Saved to server" />
    );
  }
  if (state === 'error') {
    return (
      <span className="absolute top-1 right-1 bg-red-500/80 rounded-full w-2 h-2" title="Upload failed" />
    );
  }
  return null;
};

// ── Asset Card ────────────────────────────────────────────────

interface AssetCardProps {
  asset: StudioAsset;
  onInsert: (a: StudioAsset) => void;
  onDelete: (id: string) => void;
}

const AssetCard: React.FC<AssetCardProps> = ({ asset, onInsert, onDelete }) => {
  const [hovered, setHovered] = useState(false);
  const meta = asset.metadata;

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      e.dataTransfer.setData('application/x-studio-asset', asset.id);
      e.dataTransfer.setData('text/plain', asset.blobUrl);
      e.dataTransfer.effectAllowed = 'copy';
    },
    [asset.id, asset.blobUrl],
  );

  return (
    <div
      className="relative rounded-md overflow-hidden border border-studio-border bg-studio-bg cursor-grab active:cursor-grabbing group"
      draggable
      onDragStart={handleDragStart}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={asset.name}
    >
      {/* Thumbnail */}
      <div className="aspect-square">
        <AssetThumbnail asset={asset} />
      </div>

      <UploadBadge state={asset.uploadState} />

      {/* Hover overlay */}
      {hovered && (
        <div className="absolute inset-0 bg-black/70 flex flex-col justify-between p-1.5">
          <p className="text-[10px] text-white leading-tight truncate">{asset.name}</p>

          {/* Metadata tags */}
          {meta?.tags && meta.tags.length > 0 && (
            <div className="flex flex-wrap gap-0.5 max-h-10 overflow-hidden">
              {meta.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="text-[8px] px-1 py-0.5 rounded bg-studio-accent/70 text-white"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Color swatches */}
          {meta?.colors && meta.colors.length > 0 && (
            <div className="flex gap-0.5">
              {meta.colors.slice(0, 5).map((color) => (
                <span
                  key={color}
                  className="w-3 h-3 rounded-full border border-white/20"
                  style={{ background: color }}
                  title={color}
                />
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-1 mt-1">
            <button
              className="flex-1 text-[9px] py-0.5 rounded bg-studio-accent text-white hover:bg-studio-accent/80"
              onClick={(e) => { e.stopPropagation(); onInsert(asset); }}
            >
              Insert
            </button>
            <button
              className="px-1.5 text-[9px] py-0.5 rounded bg-red-700/80 text-white hover:bg-red-600"
              onClick={(e) => { e.stopPropagation(); onDelete(asset.id); }}
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface RemoteAssetCardProps {
  asset: ServerAsset;
  onInsert: (a: ServerAsset) => void;
  onAddToLibrary: (a: ServerAsset) => void;
  onSliceAnalyze?: (a: ServerAsset) => void;
}

const RemoteAssetCard: React.FC<RemoteAssetCardProps> = ({ asset, onInsert, onAddToLibrary, onSliceAnalyze }) => {
  const previewUrl = `${API_BASE}${asset.publicUrl}`;
  const metadata = parseMetadata(asset.metadata ?? '{}');
  const [hovered, setHovered] = useState(false);

  const isImage = asset.mimeType.startsWith('image/');
  const isVideo = asset.mimeType.startsWith('video/');

  return (
    <div
      className="relative rounded-md overflow-hidden border border-studio-border bg-studio-bg group"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={asset.fileName}
    >
      <div className="aspect-square">
        {isImage ? (
          <img src={previewUrl} alt={asset.fileName} className="w-full h-full object-cover" loading="lazy" />
        ) : isVideo ? (
          <video src={previewUrl} className="w-full h-full object-cover" muted preload="metadata" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-2xl bg-studio-surface">
            🎵
          </div>
        )}
      </div>

      <span className="absolute top-1 right-1 bg-blue-600/80 rounded px-1 py-0.5 text-[8px] text-white">
        Server
      </span>

      {hovered && (
        <div className="absolute inset-0 bg-black/70 flex flex-col justify-between p-1.5">
          <p className="text-[10px] text-white leading-tight truncate">{asset.fileName}</p>
          {metadata.tags && metadata.tags.length > 0 && (
            <div className="flex flex-wrap gap-0.5 max-h-10 overflow-hidden">
              {metadata.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="text-[8px] px-1 py-0.5 rounded bg-studio-accent/70 text-white">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-1 mt-1">
            <button
              className="flex-1 text-[9px] py-0.5 rounded bg-studio-accent text-white hover:bg-studio-accent/80"
              onClick={(e) => {
                e.stopPropagation();
                onInsert(asset);
              }}
            >
              Insert
            </button>
            <button
              className="flex-1 text-[9px] py-0.5 rounded border border-blue-600/70 text-blue-200 hover:bg-blue-800/50"
              onClick={(e) => {
                e.stopPropagation();
                onAddToLibrary(asset);
              }}
            >
              + Lib
            </button>
            {onSliceAnalyze && (
              <button
                className="px-1.5 text-[9px] py-0.5 rounded bg-purple-700/80 text-white hover:bg-purple-600"
                onClick={(e) => {
                  e.stopPropagation();
                  onSliceAnalyze(asset);
                }}
                title="多粒度切片分析"
              >
                🔬
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ── Asset Slice Modal ─────────────────────────────────────────

const AssetSliceModal: React.FC<{ asset: ServerAsset; onClose: () => void }> = ({ asset, onClose }) => {
  const meta = parseMetadata(asset.metadata ?? '{}');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="w-[480px] max-h-[80vh] overflow-y-auto rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">🔬 多粒度素材分析</h3>
            <p className="text-[11px] text-zinc-400 mt-0.5 truncate max-w-[340px]">{asset.fileName}</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-lg leading-none">✕</button>
        </div>

        {meta.productDimension && (Object.keys(meta.productDimension).length > 0) && (
          <section className="mb-4 rounded-lg bg-zinc-800 p-3 border border-zinc-700">
            <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">商品维度</p>
            <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
              {meta.productDimension.theme && <div><span className="text-zinc-500">主题：</span>{meta.productDimension.theme}</div>}
              {meta.productDimension.category && <div><span className="text-zinc-500">品类：</span>{meta.productDimension.category}</div>}
            </div>
            {meta.productDimension.productAttributes && meta.productDimension.productAttributes.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {meta.productDimension.productAttributes.map((attr) => (
                  <span key={attr} className="px-1.5 py-0.5 rounded bg-blue-900/60 text-[10px] text-blue-200">{attr}</span>
                ))}
              </div>
            )}
          </section>
        )}

        {meta.videoDimension && (Object.keys(meta.videoDimension).length > 0) && (
          <section className="mb-4 rounded-lg bg-zinc-800 p-3 border border-zinc-700">
            <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">视频维度</p>
            {meta.videoDimension.summary && (
              <p className="text-xs text-zinc-300 mb-2 leading-relaxed">{meta.videoDimension.summary}</p>
            )}
            <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
              {meta.videoDimension.mood && <div><span className="text-zinc-500">情绪：</span>{meta.videoDimension.mood}</div>}
              {meta.videoDimension.style && <div><span className="text-zinc-500">风格：</span>{meta.videoDimension.style}</div>}
            </div>
            {meta.videoDimension.suggestedUseCases && meta.videoDimension.suggestedUseCases.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {meta.videoDimension.suggestedUseCases.map((u) => (
                  <span key={u} className="px-1.5 py-0.5 rounded bg-purple-900/60 text-[10px] text-purple-200">{u}</span>
                ))}
              </div>
            )}
          </section>
        )}

        {meta.slices && meta.slices.length > 0 && (
          <section>
            <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
              切片维度 ({meta.slices.length})
            </p>
            <div className="space-y-2">
              {meta.slices.map((slice) => (
                <div key={slice.sliceIndex} className="rounded-lg bg-zinc-800 border border-zinc-700 p-3">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[9px] font-mono bg-zinc-700 px-1.5 py-0.5 rounded text-zinc-300">
                      {slice.startSec}s–{slice.endSec}s
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-200">切片 {slice.sliceIndex + 1}</span>
                  </div>
                  <p className="text-[11px] text-zinc-300 mb-1.5 leading-relaxed">{slice.description}</p>
                  {slice.tags && slice.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {slice.tags.map((tag) => (
                        <span key={tag} className="px-1 py-0.5 rounded bg-studio-accent/60 text-[9px] text-white">{tag}</span>
                      ))}
                    </div>
                  )}
                  {slice.keyObjects && slice.keyObjects.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {slice.keyObjects.map((obj) => (
                        <span key={obj} className="px-1 py-0.5 rounded bg-zinc-700 text-[9px] text-zinc-300">📦 {obj}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {!meta.slices && !meta.productDimension && !meta.videoDimension && (
          <p className="text-xs text-zinc-500 text-center py-8">分析结果正在生成…</p>
        )}

        {meta.slicedAt && (
          <p className="text-[9px] text-zinc-600 mt-3 text-right">
            分析时间：{new Date(meta.slicedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
};

// ── Asset Panel ───────────────────────────────────────────────

export const AssetPanel: React.FC = () => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [searchMode, setSearchMode] = useState<'keyword' | 'hybrid'>('hybrid');
  const [keywordWeight, setKeywordWeight] = useState(0.75);
  const [vectorWeight, setVectorWeight] = useState(0.25);
  const [minSimilarity, setMinSimilarity] = useState(0.05);
  const [serverSearchMatchedIds, setServerSearchMatchedIds] = useState<Set<string> | null>(null);
  const [serverSearchResults, setServerSearchResults] = useState<ServerAsset[]>([]);
  const [searchMeta, setSearchMeta] = useState<AssetSearchMeta | null>(null);
  const [serverSearching, setServerSearching] = useState(false);
  const [slicingAssetId, setSlicingAssetId] = useState<string | null>(null);
  const [sliceViewAsset, setSliceViewAsset] = useState<ServerAsset | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backfilledProjectsRef = useRef<Set<string>>(new Set());

  const assets = useStudioStore((s) => s.assets);
  const projectId = useStudioStore((s) => s.projectId);
  const uploadAsset = useStudioStore((s) => s.uploadAsset);
  const addAssetNode = useStudioStore((s) => s.addAssetNode);
  const refreshAssets = useStudioStore((s) => s.refreshAssets);
  const addToast = useStudioStore((s) => s.addToast);

  useEffect(() => {
    refreshAssets();
  }, [refreshAssets]);

  // Best-effort embedding backfill so hybrid search can work on historical assets.
  useEffect(() => {
    if (!projectId || projectId.startsWith('local-')) return;
    if (backfilledProjectsRef.current.has(projectId)) return;

    backfilledProjectsRef.current.add(projectId);
    assetsApi.backfillEmbeddings(projectId, 300).catch(() => {
      // Silent fallback: search still works in keyword-only path when embeddings are missing.
    });
  }, [projectId]);

  // Server-side search (debounced): improves recall with metadata tags/description from understanding.
  useEffect(() => {
    const q = search.trim();
    if (!q || !projectId || projectId.startsWith('local-')) {
      setServerSearchMatchedIds(null);
      setServerSearchResults([]);
      setSearchMeta(null);
      setServerSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setServerSearching(true);
      try {
        const results = await assetsApi.search(projectId, q, 100, searchMode, {
          keywordWeight,
          vectorWeight,
          minSimilarity,
        });
        if (!cancelled) {
          setServerSearchResults(results.assets);
          setServerSearchMatchedIds(new Set(results.assets.map((a) => a.id)));
          setSearchMeta(results.meta);
        }
      } catch {
        if (!cancelled) {
          setServerSearchMatchedIds(null);
          setServerSearchResults([]);
          setSearchMeta(null);
        }
      } finally {
        if (!cancelled) setServerSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, projectId, searchMode, keywordWeight, vectorWeight, minSimilarity]);

  // ── File handling ───────────────────────────────────────────

  const processFiles = useCallback(
    async (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        await uploadAsset(file);
      }
    },
    [uploadAsset],
  );

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        await processFiles(e.dataTransfer.files);
      }
    },
    [processFiles],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const handleFileInput = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        await processFiles(e.target.files);
        e.target.value = '';
      }
    },
    [processFiles],
  );

  // ── Delete ──────────────────────────────────────────────────

  const handleDelete = useCallback((id: string) => {
    import('@/runtime/asset-runtime').then(({ assetRuntime }) => {
      assetRuntime.removeAsset(id);
    });
  }, []);

  const hydrateFromServerAsset = useCallback(async (serverAsset: ServerAsset): Promise<StudioAsset> => {
    const metadata = parseMetadata(serverAsset.metadata ?? '{}');
    const publicUrl = `${API_BASE}${serverAsset.publicUrl}`;
    const runtimeModule = await import('@/runtime/asset-runtime');
    return runtimeModule.assetRuntime.registerServerAsset({
      serverId: serverAsset.id,
      name: serverAsset.fileName,
      mimeType: serverAsset.mimeType,
      fileSize: serverAsset.fileSize,
      publicUrl,
      metadata,
    });
  }, []);

  const handleInsertRemote = useCallback(async (serverAsset: ServerAsset) => {
    const localAsset = await hydrateFromServerAsset(serverAsset);
    addAssetNode(localAsset);
  }, [addAssetNode, hydrateFromServerAsset]);

  const handleAddRemoteToLibrary = useCallback(async (serverAsset: ServerAsset) => {
    await hydrateFromServerAsset(serverAsset);
    addToast(`Added ${serverAsset.fileName} to local asset library`, 'success');
  }, [addToast, hydrateFromServerAsset]);

  const handleSliceAnalyze = useCallback(async (serverAsset: ServerAsset) => {
    setSlicingAssetId(serverAsset.id);
    try {
      const updated = await assetsApi.sliceAnalyze(serverAsset.id);
      setSliceViewAsset(updated);
    } catch (err) {
      addToast(err instanceof Error ? err.message : '切片分析失败', 'error');
    } finally {
      setSlicingAssetId(null);
    }
  }, [addToast]);

  // ── Filtering ───────────────────────────────────────────────

  const filtered = assets.filter((a) => {
    if (activeTab !== 'all' && a.category !== activeTab) return false;
    if (search) {
      const q = search.toLowerCase();
      const nameMatch = a.name.toLowerCase().includes(q);
      const tagMatch = a.metadata?.tags?.some((t) => t.toLowerCase().includes(q)) ?? false;
      const localMatch = nameMatch || tagMatch;
      const serverMatch = !!a.serverId && !!serverSearchMatchedIds?.has(a.serverId);
      return localMatch || serverMatch;
    }
    return true;
  });

  const remoteOnlyMatches = serverSearchResults.filter((sa) => {
    const alreadyLocal = assets.some((local) => local.serverId === sa.id);
    if (alreadyLocal) return false;
    if (activeTab !== 'all') {
      const category = sa.mimeType.startsWith('image/')
        ? 'image'
        : sa.mimeType.startsWith('video/')
          ? 'video'
          : sa.mimeType.startsWith('audio/')
            ? 'audio'
            : 'unknown';
      if (category !== activeTab) return false;
    }
    return true;
  });

  const counts: Record<FilterTab, number> = {
    all: assets.length,
    image: assets.filter((a) => a.category === 'image').length,
    video: assets.filter((a) => a.category === 'video').length,
    audio: assets.filter((a) => a.category === 'audio').length,
  };

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'image', label: '🖼 Img' },
    { id: 'video', label: '🎬 Vid' },
    { id: 'audio', label: '🎵 Aud' },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header + upload button */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-studio-border">
        <span className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
          Assets
        </span>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="text-[10px] px-2 py-1 rounded bg-studio-accent text-white hover:bg-studio-accent/80 transition-colors"
        >
          + Upload
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*"
          className="hidden"
          onChange={handleFileInput}
        />
      </div>

      {/* Filter tabs */}
      <div className="flex gap-0.5 px-2 pt-2 pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 text-[9px] py-1 rounded transition-colors ${
              activeTab === tab.id
                ? 'bg-studio-accent text-white'
                : 'bg-studio-surface text-studio-muted hover:text-studio-text'
            }`}
          >
            {tab.label}
            {counts[tab.id] > 0 && (
              <span className="ml-0.5 text-[8px] opacity-70">({counts[tab.id]})</span>
            )}
          </button>
        ))}
      </div>

      {/* Search */}
      {assets.length > 4 && (
        <div className="px-2 pb-1">
          <input
            type="text"
            placeholder="Search assets…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-[11px] px-2 py-1 rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
          />
          <div className="mt-1 flex gap-1">
            <button
              type="button"
              onClick={() => setSearchMode('keyword')}
              className={`text-[9px] px-2 py-0.5 rounded border transition-colors ${
                searchMode === 'keyword'
                  ? 'border-studio-accent bg-studio-accent text-white'
                  : 'border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              Keyword
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('hybrid')}
              className={`text-[9px] px-2 py-0.5 rounded border transition-colors ${
                searchMode === 'hybrid'
                  ? 'border-studio-accent bg-studio-accent text-white'
                  : 'border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              Hybrid
            </button>
          </div>
          {searchMode === 'hybrid' && (
            <div className="mt-2 rounded border border-studio-border p-2 bg-studio-bg/50 space-y-1.5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-studio-muted">Keyword Weight</span>
                  <span className="text-[9px] text-studio-text">{keywordWeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={keywordWeight}
                  onChange={(e) => setKeywordWeight(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-studio-muted">Vector Weight</span>
                  <span className="text-[9px] text-studio-text">{vectorWeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={vectorWeight}
                  onChange={(e) => setVectorWeight(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-studio-muted">Min Similarity</span>
                  <span className="text-[9px] text-studio-text">{minSimilarity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={minSimilarity}
                  onChange={(e) => setMinSimilarity(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          )}
          {serverSearching && (
            <p className="mt-1 text-[9px] text-studio-muted">Searching server metadata…</p>
          )}
          {!serverSearching && searchMeta && (
            <div className="mt-1 text-[9px] text-studio-muted leading-relaxed">
              <p>
                {searchMeta.mode.toUpperCase()} · {searchMeta.returnedCount}/{searchMeta.matchedCount} shown · {searchMeta.totalCandidates} candidates
              </p>
              <p>
                kw {searchMeta.keywordWeight.toFixed(2)} / vec {searchMeta.vectorWeight.toFixed(2)} · min sim {searchMeta.minSimilarity.toFixed(2)}
                {searchMeta.avgVectorScore != null ? ` · avg sim ${searchMeta.avgVectorScore.toFixed(2)}` : ''}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Drop zone / grid */}
      <div
        className="flex-1 overflow-y-auto px-2 pb-2"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {filtered.length === 0 && remoteOnlyMatches.length === 0 ? (
          <div
            className={`mt-2 rounded border-2 border-dashed flex flex-col items-center justify-center py-8 text-center transition-colors ${
              isDragOver
                ? 'border-studio-accent bg-studio-accent/10'
                : 'border-studio-border'
            }`}
          >
            <p className="text-[11px] text-studio-muted">
              {assets.length === 0
                ? isDragOver
                  ? 'Drop files here'
                  : 'Drag & drop or click Upload'
                : 'No assets match filter'}
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-2 gap-1.5 mt-1.5 ${
              isDragOver ? 'ring-2 ring-studio-accent rounded' : ''
            }`}
          >
            {filtered.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                onInsert={addAssetNode}
                onDelete={handleDelete}
              />
            ))}
            {remoteOnlyMatches.map((asset) => (
              <RemoteAssetCard
                key={`remote-${asset.id}`}
                asset={asset}
                onInsert={handleInsertRemote}
                onAddToLibrary={handleAddRemoteToLibrary}
                onSliceAnalyze={slicingAssetId ? undefined : handleSliceAnalyze}
              />
            ))}
          </div>
        )}
      </div>

      {sliceViewAsset && (
        <AssetSliceModal asset={sliceViewAsset} onClose={() => setSliceViewAsset(null)} />
      )}
    </div>
  );
};
