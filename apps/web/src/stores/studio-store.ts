import { create } from 'zustand';
import { TimelineEngine } from 'editor-core';
import type { EditOperation } from 'editor-core';
import type { SceneComposition, ImageNode, VideoNode, FrameNumber, DurationInFrames } from 'shared';
import { createNodeId } from 'shared';
import { frameSync } from '../runtime/frame-sync';
import { renderSession, type RenderSessionState } from '../runtime/render-session';
import { assetRuntime, type StudioAsset } from '../runtime/asset-runtime';
import { assetsApi, projectsApi, scriptsApi, generationApi, parseMetadata, API_BASE, pollUntil, type GenerationMode, type ServerGeneratedAsset } from '../lib/api';
import { buildCompositionFromScene, type StylePreset } from 'agent-core/client';
import type { StoryboardGenerationOutput, ScriptGenerationOutput, UserInput } from 'agent-core/client';

export type PanelId = 'assets' | 'inspector' | 'workflow' | 'storyboard' | 'script' | 'creation' | 'dashboard' | 'viral' | 'coldstart' | 'compliance' | 'tts' | 'bgm' | 'clip' | 'tasks' | 'none';

export interface ViralHint {
  templateId: string;
  title: string;
  hookType: string;
  style: string;
  sellingPoints: string[];
  narrationPattern: string;
}
export type WorkflowStatus = 'idle' | 'generating' | 'completed' | 'failed';
export type ToastType = 'info' | 'success' | 'error' | 'warning';
export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

const GENERATION_POLL_MAX_ATTEMPTS = 40;
const GENERATION_POLL_INITIAL_MS = 1200;
const GENERATION_POLL_MAX_MS = 7000;
const RETRY_POLL_MAX_ATTEMPTS = 20;

function isTerminalAssetStatus(status: ServerGeneratedAsset['status']): boolean {
  return status === 'completed' || status === 'failed';
}

function normalizeStylePreset(raw?: string): StylePreset {
  const allowed: StylePreset[] = ['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech'];
  if (raw && allowed.includes(raw as StylePreset)) return raw as StylePreset;
  return 'commercial';
}

export interface StudioState {
  // Engine — single source of truth for the active scene
  engine: TimelineEngine | null;

  // All generated scenes (multi-scene support)
  sceneCompositions: SceneComposition[];
  activeSceneIndex: number;
  storyboard: StoryboardGenerationOutput | null;
  script: ScriptGenerationOutput | null;

  // Observable UI state (derived from engine, never duplicated)
  selectedNodeIds: string[];
  activePanel: PanelId;
  timelineZoom: number;
  workflowStatus: WorkflowStatus;
  isGenerating: boolean;

  // Render session (observable)
  renderState: RenderSessionState;

  // Asset runtime (observable)
  assets: StudioAsset[];

  // Current project (for server-side asset persistence)
  projectId: string | null;

  // Server-persisted script ID (after save)
  serverScriptId: string | null;
  storyboardServerOutOfSync: boolean;
  storyboardSyncing: boolean;

  // Last generation options (for server save)
  lastGenerateOptions: { prompt: string; tone?: string; productCategory?: string; durationTarget?: number; stylePreset?: string } | null;

  // AI visual generation state (Volcengine)
  generatedSceneAssets: ServerGeneratedAsset[];
  generationPending: boolean;
  generationProgressMessage: string | null;
  generationRetryCount: number;

  // Server render job state
  renderJobId: string | null;
  renderJobProgress: number;
  renderJobStatus: 'idle' | 'queued' | 'running' | 'completed' | 'failed';
  renderOutputUrl: string | null;

  // BGM track selected for the current scene
  bgmTrack: string | null;

  // Toast notifications
  toasts: Toast[];
  addToast: (
    message: string,
    type?: ToastType,
    options?: {
      actionLabel?: string;
      onAction?: () => void;
      durationMs?: number;
    },
  ) => void;
  removeToast: (id: string) => void;

  // Actions
  initEngine: (engine: TimelineEngine) => void;
  loadScene: (index: number) => void;
  applyOperation: (op: EditOperation) => void;
  undo: () => void;
  redo: () => void;
  selectNode: (id: string) => void;
  deselectAll: () => void;
  setTimelineZoom: (zoom: number) => void;
  setActivePanel: (panel: PanelId) => void;
  generateFromPrompt: (prompt: string, options?: Partial<UserInput>) => Promise<void>;
  startRender: () => Promise<void>;
  refreshAssets: () => void;
  /** Upload a file to the server and enrich with image understanding metadata */
  uploadAsset: (file: File) => Promise<void>;
  /** Add an uploaded asset node (image or video) to the active composition */
  addAssetNode: (asset: StudioAsset) => void;
  /** Lazy-create a server project and return its id */
  ensureProjectId: () => Promise<string>;
  /** Load server-persisted assets for the current project */
  syncServerAssets: () => Promise<void>;
  /** Patch a storyboard scene's editable fields */
  updateStoryboardScene: (index: number, patch: Partial<{ title: string; description: string; promptText: string; cameraMotion: string; transition: string; durationInFrames: number }>) => void;
  /** Insert a new scene after the given index */
  insertStoryboardSceneAfter: (index: number) => Promise<void>;
  /** Remove scene at index (keeps at least one scene) */
  removeStoryboardScene: (index: number) => Promise<void>;
  /** Move scene from one index to another */
  moveStoryboardScene: (fromIndex: number, toIndex: number) => Promise<void>;
  /** Persist current storyboard snapshot to server */
  syncStoryboardToServer: () => Promise<void>;
  /** Rebuild the SceneComposition for a specific scene index using current storyboard data */
  rebuildSceneComposition: (index: number, options?: { mode?: 'full' | 'visual-only' }) => Promise<void>;
  /** Trigger server-side script regeneration (whole script/storyboard/compositions) */
  regenerateScriptOnServer: (overrides?: Partial<UserInput>) => Promise<void>;
  /** Save the current script+storyboard to the server */
  saveScriptToServer: () => Promise<string | null>;
  /** Generate AI visuals (images or video clips) for all storyboard scenes */
  generateSceneVisuals: (mode: GenerationMode) => Promise<void>;
  /** Refresh generated scene assets from server */
  pollGeneratedAssets: () => Promise<ServerGeneratedAsset[]>;
  /** Generate TTS narration from the script text */
  generateNarration: () => Promise<void>;
  /** Submit a render job to the server and track progress via SSE */
  startServerRender: (options?: { outputFormat?: string; outputResolution?: string }) => Promise<void>;
  /** Submit a partial render for a specific storyboard scene */
  startPartialRenderForScene: (sceneIndex: number) => Promise<void>;
  /** Submit a partial render for the active storyboard scene */
  startPartialRenderForActiveScene: () => Promise<void>;
  /** Set the BGM track URL for the current scene */
  setBgmTrack: (url: string | null) => void;
  /** Retry a single failed generated asset */
  retrySceneAsset: (assetId: string) => Promise<void>;
  /** Load a completed server script by ID into the active studio state */
  loadScriptById: (scriptId: string) => Promise<void>;
  /** Apply clip assembly plan durations and transitions to storyboard scenes */
  applyClipPlan: (clips: Array<{ sceneIndex: number; durationFrames: number; transition: string }>) => void;

  // Viral DNA hint (from viral library)
  viralHint: ViralHint | null;
  setViralHint: (hint: ViralHint | null) => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  engine: null,
  sceneCompositions: [],
  activeSceneIndex: 0,
  storyboard: null,
  script: null,
  selectedNodeIds: [],
  activePanel: 'inspector',
  timelineZoom: 2,
  workflowStatus: 'idle',
  isGenerating: false,
  renderState: renderSession.snapshot,
  assets: [],
  projectId: null,
  serverScriptId: null,
  storyboardServerOutOfSync: false,
  storyboardSyncing: false,
  lastGenerateOptions: null,
  generatedSceneAssets: [],
  generationPending: false,
  generationProgressMessage: null,
  generationRetryCount: 0,
  renderJobId: null,
  renderJobProgress: 0,
  renderJobStatus: 'idle',
  renderOutputUrl: null,
  bgmTrack: null,
  toasts: [],
  viralHint: null,

  initEngine: (engine: TimelineEngine) => {
    frameSync.bind(engine);
    set({ engine });
  },

  /** Switch the active scene by index and load it into the TimelineEngine */
  loadScene: (index: number) => {
    const { sceneCompositions, initEngine } = get();
    if (index < 0 || index >= sceneCompositions.length) return;
    const composition = sceneCompositions[index];
    const engine = new TimelineEngine(composition);
    initEngine(engine);
    set({ activeSceneIndex: index });
  },

  applyOperation: (op: EditOperation) => {
    const { engine } = get();
    if (!engine) return;
    try {
      const result = engine.apply(op);
      if (result.changedNodeIds.length > 0) {
        set({ selectedNodeIds: [result.changedNodeIds[0]] });
      }
    } catch {
      // handled
    }
  },

  undo: () => {
    const { engine } = get();
    if (engine?.canUndo) engine.undo();
  },

  redo: () => {
    const { engine } = get();
    if (engine?.canRedo) engine.redo();
  },

  selectNode: (id: string) => set({ selectedNodeIds: [id] }),
  deselectAll: () => set({ selectedNodeIds: [] }),
  setTimelineZoom: (zoom: number) => set({ timelineZoom: Math.max(0.5, Math.min(10, zoom)) }),
  setActivePanel: (panel: PanelId) => set({ activePanel: panel }),

  generateFromPrompt: async (prompt: string, options?: Partial<UserInput>) => {
    set({ isGenerating: true, workflowStatus: 'generating', serverScriptId: null, lastGenerateOptions: { prompt, tone: options?.tone, productCategory: options?.productCategory, durationTarget: options?.durationTarget, stylePreset: options?.stylePreset } });
    try {
      // Ensure project exists, then submit generation to server
      const projectId = await get().ensureProjectId();
      const result = await scriptsApi.generate({
        projectId,
        prompt,
        productTitle: options?.productCategory ?? '',
        productCategory: options?.productCategory ?? 'generic',
        tone: options?.tone ?? 'professional',
        targetAudience: options?.targetAudience,
        durationTarget: options?.durationTarget ?? 15,
        stylePreset: options?.stylePreset ?? 'commercial',
      });

      // Poll until the server-side workflow completes
      let scriptRecord: Awaited<ReturnType<typeof scriptsApi.get>> | null = null;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          scriptRecord = await scriptsApi.get(result.id);
          if (scriptRecord.status === 'completed' || scriptRecord.status === 'failed') break;
        } catch {
          // keep polling
        }
      }

      if (!scriptRecord || scriptRecord.status !== 'completed') {
        set({ isGenerating: false, workflowStatus: 'failed' });
        get().addToast('Generation failed — server timeout', 'error');
        return;
      }

      // Parse the server-generated compositions
      const scriptObj = scriptRecord.scriptJson ? JSON.parse(scriptRecord.scriptJson) : null;
      const storyboardObj = scriptRecord.storyboardJson ? JSON.parse(scriptRecord.storyboardJson) : null;
      const compositionsObj: SceneComposition[] = scriptRecord.compositionsJson
        ? JSON.parse(scriptRecord.compositionsJson)
        : [];

      const status = scriptRecord.status === 'completed' ? 'completed' as const : 'failed' as const;

      // Wire the first SceneComposition into the TimelineEngine
      let engine: TimelineEngine | null = get().engine;
      if (compositionsObj.length > 0) {
        engine = new TimelineEngine(compositionsObj[0]);
        get().initEngine(engine);
      }

      set({
        sceneCompositions: compositionsObj,
        storyboard: storyboardObj,
        script: scriptObj,
        serverScriptId: result.id,
        storyboardServerOutOfSync: false,
        activeSceneIndex: 0,
        isGenerating: false,
        workflowStatus: status,
        activePanel: compositionsObj.length > 0 ? 'storyboard' : 'inspector',
      });
      if (status === 'completed') {
        get().addToast(`✓ ${compositionsObj.length} scenes generated`, 'success');
      } else {
        get().addToast('Generation failed — please retry', 'error');
      }
    } catch (err) {
      console.error('[StudioStore] generateFromPrompt failed:', err);
      set({ isGenerating: false, workflowStatus: 'failed' });
      get().addToast('Generation error — check console', 'error');
    }
  },

  startRender: async () => {
    const { engine } = get();
    if (!engine) return;
    // Subscribe to render session updates
    const unsub = renderSession.subscribe(() => {
      set({ renderState: renderSession.snapshot });
    });
    try {
      await renderSession.render(engine.composition);
    } finally {
      unsub();
      set({ renderState: renderSession.snapshot });
    }
  },

  refreshAssets: () => {
    set({ assets: assetRuntime.allAssets });
    const unsub = assetRuntime.subscribe(() => {
      set({ assets: assetRuntime.allAssets });
    });
    return () => unsub();
  },

  ensureProjectId: async () => {
    const existing = get().projectId;
    if (existing) return existing;
    try {
      const id = await projectsApi.getOrCreateId('My Project');
      set({ projectId: id });
      return id;
    } catch {
      // Server unavailable — use a client-side fallback id
      const fallback = `local-${Date.now()}`;
      set({ projectId: fallback });
      return fallback;
    }
  },

  uploadAsset: async (file: File) => {
    // Add locally first so it appears immediately
    const localAsset = await assetRuntime.addFile(file);
    set({ assets: assetRuntime.allAssets });

    try {
      const projectId = await get().ensureProjectId();
      // Mark as uploading
      assetRuntime.updateAsset(localAsset.id, { uploadState: 'uploading' });
      set({ assets: assetRuntime.allAssets });

      const serverAsset = await assetsApi.upload(file, projectId);

      // Patch local asset with server info and any initial metadata
      const metadata = parseMetadata(serverAsset.metadata ?? '{}');
      assetRuntime.updateAsset(localAsset.id, {
        uploadState: 'uploaded',
        serverId: serverAsset.id,
        publicUrl: `${API_BASE}${serverAsset.publicUrl}`,
        metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
      });
      set({ assets: assetRuntime.allAssets });

      // Poll once after 3s for understanding result (best-effort)
      if (file.type.startsWith('image/')) {
        setTimeout(async () => {
          try {
            const enriched = await assetsApi.analyze(serverAsset.id);
            const enrichedMeta = parseMetadata(enriched.metadata ?? '{}');
            assetRuntime.updateAsset(localAsset.id, { metadata: enrichedMeta });
            set({ assets: assetRuntime.allAssets });
          } catch { /* best-effort */ }
        }, 3000);
      }
    } catch (err) {
      console.warn('[Studio] Server upload failed, keeping local asset:', err);
      assetRuntime.updateAsset(localAsset.id, { uploadState: 'error' });
      set({ assets: assetRuntime.allAssets });
    }
  },

  addAssetNode: (asset: StudioAsset) => {
    const { engine, applyOperation } = get();
    if (!engine) return;
    const composition = engine.composition;
    const rootNodeId = composition.rootNodeId;
    const newId = createNodeId();
    const zIndex = Object.keys(composition.nodes).length;
    const cx = composition.bounds.width / 2;
    const cy = composition.bounds.height / 2;
    const baseTransform = {
      position: { x: cx, y: cy },
      scale: { x: 1, y: 1 },
      rotation: 0,
      opacity: 1,
      anchorPoint: { x: 0.5, y: 0.5 },
      skew: { x: 0, y: 0 },
      crop: null,
    };

    const assetUrl = asset.publicUrl ?? asset.blobUrl;

    if (asset.category === 'image') {
      const node: ImageNode = {
        type: 'image',
        id: newId,
        parentId: rootNodeId,
        childrenIds: [],
        assetUrl,
        fit: 'contain',
        transform: baseTransform,
        animations: [],
        visibility: 'visible',
        lockState: 'editable',
        zIndex,
        renderLayer: 'content',
        blendMode: 'normal',
      };
      applyOperation({ type: 'addNode', payload: { node, parentId: rootNodeId, index: -1 } });
    } else if (asset.category === 'video') {
      const node: VideoNode = {
        type: 'video',
        id: newId,
        parentId: rootNodeId,
        childrenIds: [],
        assetUrl,
        trimStart: 0 as FrameNumber,
        trimDuration: composition.durationInFrames as unknown as DurationInFrames,
        playbackSpeed: 1,
        loop: false,
        transform: baseTransform,
        animations: [],
        visibility: 'visible',
        lockState: 'editable',
        zIndex,
        renderLayer: 'content',
        blendMode: 'normal',
      };
      applyOperation({ type: 'addNode', payload: { node, parentId: rootNodeId, index: -1 } });
    }
  },

  syncServerAssets: async () => {
    const { projectId } = get();
    if (!projectId || projectId.startsWith('local-')) return;
    try {
      const serverAssets = await assetsApi.list(projectId);
      for (const sa of serverAssets) {
        const meta = parseMetadata(sa.metadata ?? '{}');
        // Register in asset runtime as "uploaded" entries (no blob URL — use server URL)
        const existing = assetRuntime.allAssets.find((a) => a.serverId === sa.id);
        if (!existing) {
          // Add a placeholder asset backed by server URL only
          const serverUrl = `${API_BASE}${sa.publicUrl}`;
          const localAsset = await assetRuntime.addFile(
            // Create a synthetic File-like blob from the URL (fetch the file)
            // This is best-effort — skip if we can't reach server
            new File([], sa.fileName, { type: sa.mimeType }),
          );
          // Overwrite the blob URL with the server URL immediately
          assetRuntime.updateAsset(localAsset.id, {
            blobUrl: serverUrl,
            publicUrl: serverUrl,
            serverId: sa.id,
            uploadState: 'uploaded',
            metadata: Object.keys(meta).length > 0 ? meta : undefined,
          });
        }
      }
      set({ assets: assetRuntime.allAssets });
    } catch { /* server unavailable */ }
  },

  updateStoryboardScene: (index, patch) => {
    const { storyboard } = get();
    if (!storyboard) return;
    const updatedScenes = storyboard.scenes.map((s, i) =>
      i === index ? { ...s, ...patch } : s,
    );
    set({ storyboard: { ...storyboard, scenes: updatedScenes }, storyboardServerOutOfSync: true });
  },

  insertStoryboardSceneAfter: async (index) => {
    const { storyboard, sceneCompositions, activeSceneIndex, lastGenerateOptions, serverScriptId } = get();
    if (!storyboard?.scenes[index]) return;

    const source = storyboard.scenes[index]!;
    const inserted = {
      ...source,
      title: `Scene ${index + 2}`,
      description: source.description || 'New scene',
      promptText: source.promptText || source.description || source.title,
      durationInFrames: source.durationInFrames,
      transition: source.transition || 'cut',
      cameraMotion: source.cameraMotion || 'static',
    };

    if (serverScriptId) {
      try {
        const result = await scriptsApi.insertScene(serverScriptId, {
          afterSceneIndex: source.index,
          patch: inserted,
          stylePreset: lastGenerateOptions?.stylePreset,
        });

        const nextActive = activeSceneIndex > index ? activeSceneIndex + 1 : activeSceneIndex;
        set({
          storyboard: result.storyboard,
          sceneCompositions: result.compositions,
          activeSceneIndex: nextActive,
          storyboardServerOutOfSync: false,
        });
        get().addToast(`Inserted scene ${index + 2}`, 'success');
        return;
      } catch (err) {
        console.warn('[Studio] server insert scene failed, falling back to local edit:', err);
        get().addToast('Server scene insert failed, applied locally only', 'warning');
      }
    }

    const nextScenes = [...storyboard.scenes];
    nextScenes.splice(index + 1, 0, inserted);
    const reindexedScenes = nextScenes.map((scene, i) => ({ ...scene, index: i }));

    const style = normalizeStylePreset(lastGenerateOptions?.stylePreset);
    const newComposition = buildCompositionFromScene(reindexedScenes[index + 1]!, style);
    const nextCompositions = [...sceneCompositions];
    nextCompositions.splice(index + 1, 0, newComposition);

    set({
      storyboard: { ...storyboard, scenes: reindexedScenes },
      sceneCompositions: nextCompositions,
      activeSceneIndex: activeSceneIndex > index ? activeSceneIndex + 1 : activeSceneIndex,
      storyboardServerOutOfSync: true,
    });
    get().addToast(`Inserted scene ${index + 2}`, 'success');
  },

  removeStoryboardScene: async (index) => {
    const { storyboard, sceneCompositions, activeSceneIndex, serverScriptId, lastGenerateOptions } = get();
    if (!storyboard?.scenes[index]) return;
    if (storyboard.scenes.length <= 1) {
      get().addToast('At least one scene is required', 'warning');
      return;
    }

    const undoSnapshot = {
      storyboard,
      sceneCompositions,
      activeSceneIndex,
    };

    const restoreRemovedScene = () => {
      set({
        storyboard: undoSnapshot.storyboard,
        sceneCompositions: undoSnapshot.sceneCompositions,
        activeSceneIndex: undoSnapshot.activeSceneIndex,
        storyboardServerOutOfSync: true,
      });
      const activeComposition = undoSnapshot.sceneCompositions[undoSnapshot.activeSceneIndex];
      if (activeComposition) {
        const engine = new TimelineEngine(activeComposition);
        get().initEngine(engine);
      }
      get().addToast('Scene restored locally. Sync to server to persist.', 'info');
    };

    if (serverScriptId) {
      try {
        const result = await scriptsApi.removeScene(serverScriptId, {
          sceneIndex: storyboard.scenes[index]!.index,
          stylePreset: lastGenerateOptions?.stylePreset,
        });
        const nextActive = result.nextActiveSceneIndex;
        set({
          storyboard: result.storyboard,
          sceneCompositions: result.compositions,
          activeSceneIndex: nextActive,
          storyboardServerOutOfSync: false,
        });

        const activeComposition = result.compositions[nextActive];
        if (activeComposition) {
          const engine = new TimelineEngine(activeComposition);
          get().initEngine(engine);
        }

        get().addToast(`Removed scene ${index + 1}`, 'info', {
          actionLabel: 'Undo',
          onAction: restoreRemovedScene,
          durationMs: 6500,
        });
        return;
      } catch (err) {
        console.warn('[Studio] server remove scene failed, falling back to local edit:', err);
        get().addToast('Server scene delete failed, applied locally only', 'warning');
      }
    }

    const remainingScenes = storyboard.scenes.filter((_, i) => i !== index);
    const reindexedScenes = remainingScenes.map((scene, i) => ({ ...scene, index: i }));

    const remainingCompositions = sceneCompositions.filter((_, i) => i !== index);
    const nextActive = activeSceneIndex > index
      ? activeSceneIndex - 1
      : Math.min(activeSceneIndex, remainingScenes.length - 1);

    set({
      storyboard: { ...storyboard, scenes: reindexedScenes },
      sceneCompositions: remainingCompositions,
      activeSceneIndex: nextActive,
      storyboardServerOutOfSync: true,
    });

    const activeComposition = remainingCompositions[nextActive];
    if (activeComposition) {
      const engine = new TimelineEngine(activeComposition);
      get().initEngine(engine);
    }

    get().addToast(`Removed scene ${index + 1}`, 'info', {
      actionLabel: 'Undo',
      onAction: restoreRemovedScene,
      durationMs: 6500,
    });
  },

  moveStoryboardScene: async (fromIndex, toIndex) => {
    const { storyboard, sceneCompositions, activeSceneIndex, serverScriptId, lastGenerateOptions } = get();
    if (!storyboard?.scenes[fromIndex]) return;
    if (toIndex < 0 || toIndex >= storyboard.scenes.length) return;
    if (fromIndex === toIndex) return;

    if (serverScriptId) {
      try {
        const result = await scriptsApi.moveScene(serverScriptId, {
          fromSceneIndex: storyboard.scenes[fromIndex]!.index,
          toSceneIndex: storyboard.scenes[toIndex]!.index,
          stylePreset: lastGenerateOptions?.stylePreset,
        });

        let nextActive = activeSceneIndex;
        if (activeSceneIndex === fromIndex) nextActive = toIndex;
        else if (fromIndex < activeSceneIndex && activeSceneIndex <= toIndex) nextActive = activeSceneIndex - 1;
        else if (toIndex <= activeSceneIndex && activeSceneIndex < fromIndex) nextActive = activeSceneIndex + 1;

        set({
          storyboard: result.storyboard,
          sceneCompositions: result.compositions,
          activeSceneIndex: nextActive,
          storyboardServerOutOfSync: false,
        });

        const activeComposition = result.compositions[nextActive];
        if (activeComposition) {
          const engine = new TimelineEngine(activeComposition);
          get().initEngine(engine);
        }

        get().addToast(`Moved scene ${fromIndex + 1} to ${toIndex + 1}`, 'success');
        return;
      } catch (err) {
        console.warn('[Studio] server move scene failed, falling back to local edit:', err);
        get().addToast('Server scene reorder failed, applied locally only', 'warning');
      }
    }

    const nextScenes = [...storyboard.scenes];
    const [movedScene] = nextScenes.splice(fromIndex, 1);
    nextScenes.splice(toIndex, 0, movedScene!);
    const reindexedScenes = nextScenes.map((scene, i) => ({ ...scene, index: i }));

    const nextCompositions = [...sceneCompositions];
    const [movedComposition] = nextCompositions.splice(fromIndex, 1);
    nextCompositions.splice(toIndex, 0, movedComposition!);

    let nextActive = activeSceneIndex;
    if (activeSceneIndex === fromIndex) nextActive = toIndex;
    else if (fromIndex < activeSceneIndex && activeSceneIndex <= toIndex) nextActive = activeSceneIndex - 1;
    else if (toIndex <= activeSceneIndex && activeSceneIndex < fromIndex) nextActive = activeSceneIndex + 1;

    set({
      storyboard: { ...storyboard, scenes: reindexedScenes },
      sceneCompositions: nextCompositions,
      activeSceneIndex: nextActive,
      storyboardServerOutOfSync: true,
    });

    const activeComposition = nextCompositions[nextActive];
    if (activeComposition) {
      const engine = new TimelineEngine(activeComposition);
      get().initEngine(engine);
    }

    get().addToast(`Moved scene ${fromIndex + 1} to ${toIndex + 1}`, 'success');
  },

  rebuildSceneComposition: async (index, options) => {
    const { storyboard, sceneCompositions, serverScriptId, lastGenerateOptions } = get();
    if (!storyboard?.scenes[index]) return;
    const scene = storyboard.scenes[index]!;

    // Prefer server-side scene-level regeneration when script is persisted.
    if (serverScriptId) {
      try {
        const mode = options?.mode ?? 'full';
        const result = await scriptsApi.regenerateScene(serverScriptId, {
          sceneIndex: scene.index,
          patch: {
            title: scene.title,
            description: scene.description,
            durationInFrames: scene.durationInFrames,
            promptText: scene.promptText,
            cameraMotion: scene.cameraMotion,
            transition: scene.transition,
          },
          stylePreset: lastGenerateOptions?.stylePreset,
          regenerationMode: mode,
        });

        set({
          storyboard: result.storyboard,
          sceneCompositions: result.compositions,
          storyboardServerOutOfSync: false,
        });

        if (get().activeSceneIndex === index) {
          const engine = new TimelineEngine(result.compositions[index]!);
          get().initEngine(engine);
        }
        get().addToast(
          mode === 'visual-only'
            ? `Scene ${index + 1} visuals regenerated`
            : `Scene ${index + 1} regenerated`,
          'success',
        );
        return;
      } catch (err) {
        console.warn('[Studio] server scene regenerate failed, falling back to local rebuild:', err);
      }
    }

    // Fallback: local composition rebuild.
    const style: StylePreset = 'commercial';
    const newComposition = buildCompositionFromScene(scene, style);
    const updated = [...sceneCompositions];
    updated[index] = newComposition;
    set({ sceneCompositions: updated });
    set({ storyboardServerOutOfSync: true });
    if (get().activeSceneIndex === index) {
      const engine = new TimelineEngine(newComposition);
      get().initEngine(engine);
    }
    get().addToast(`Scene ${index + 1} rebuilt locally`, 'info');
  },

  regenerateScriptOnServer: async (overrides) => {
    const { serverScriptId, ensureProjectId, lastGenerateOptions } = get();

    let scriptId = serverScriptId;
    if (!scriptId) {
      await ensureProjectId();
      scriptId = await get().saveScriptToServer();
    }

    if (!scriptId) {
      get().addToast('Please save script first before server regeneration', 'warning');
      return;
    }

    set({ isGenerating: true, workflowStatus: 'generating' });

    try {
      await scriptsApi.regenerate(scriptId, {
        prompt: overrides?.prompt ?? lastGenerateOptions?.prompt,
        productCategory: overrides?.productCategory,
        tone: overrides?.tone,
        targetAudience: overrides?.targetAudience,
        durationTarget: overrides?.durationTarget,
        stylePreset: overrides?.stylePreset,
      });

      const scriptRecord = await pollUntil(
        () => scriptsApi.get(scriptId as string),
        (record) => record.status === 'completed' || record.status === 'failed',
        {
          maxAttempts: 40,
          initialIntervalMs: 1200,
          maxIntervalMs: 7000,
          backoffFactor: 1.35,
          retryOnError: true,
        },
      );

      if (scriptRecord.status !== 'completed') {
        set({ isGenerating: false, workflowStatus: 'failed' });
        get().addToast('Script regeneration failed', 'error');
        return;
      }

      const scriptObj = scriptRecord.scriptJson ? JSON.parse(scriptRecord.scriptJson) : null;
      const storyboardObj = scriptRecord.storyboardJson ? JSON.parse(scriptRecord.storyboardJson) : null;
      const compositionsObj: SceneComposition[] = scriptRecord.compositionsJson
        ? JSON.parse(scriptRecord.compositionsJson)
        : [];

      if (compositionsObj.length > 0) {
        const engine = new TimelineEngine(compositionsObj[0]!);
        get().initEngine(engine);
      }

      set({
        sceneCompositions: compositionsObj,
        storyboard: storyboardObj,
        script: scriptObj,
        serverScriptId: scriptId,
        storyboardServerOutOfSync: false,
        activeSceneIndex: 0,
        isGenerating: false,
        workflowStatus: 'completed',
        activePanel: compositionsObj.length > 0 ? 'storyboard' : 'inspector',
      });
      get().addToast('Script regenerated on server', 'success');
    } catch (err) {
      console.error('[Studio] regenerateScriptOnServer failed:', err);
      set({ isGenerating: false, workflowStatus: 'failed' });
      get().addToast('Script regeneration timed out or failed', 'error');
    }
  },

  saveScriptToServer: async () => {
    const { script, storyboard, lastGenerateOptions } = get();
    if (!script && !storyboard) return null;
    try {
      const projectId = await get().ensureProjectId();
      const prompt = lastGenerateOptions?.prompt ?? script?.body ?? storyboard?.scenes[0]?.promptText ?? 'Generate video';
      const result = await scriptsApi.generate({
        projectId,
        prompt,
        productTitle: script?.title ?? '',
        productCategory: lastGenerateOptions?.productCategory ?? 'generic',
        tone: lastGenerateOptions?.tone ?? script?.tone ?? 'professional',
        durationTarget: lastGenerateOptions?.durationTarget ?? script?.estimatedDuration ?? 15,
        stylePreset: lastGenerateOptions?.stylePreset ?? 'commercial',
      });
      set({ serverScriptId: result.id });
      return result.id;
    } catch (err) {
      console.warn('[Studio] saveScriptToServer failed:', err);
      return null;
    }
  },

  syncStoryboardToServer: async () => {
    const { storyboard, serverScriptId, activeSceneIndex, lastGenerateOptions } = get();
    if (!storyboard?.scenes.length) return;

    let scriptId = serverScriptId;
    if (!scriptId) {
      scriptId = await get().saveScriptToServer();
    }
    if (!scriptId) {
      get().addToast('Unable to sync storyboard: no server script ID', 'error');
      return;
    }

    set({ storyboardSyncing: true });
    try {
      const result = await scriptsApi.replaceStoryboard(scriptId, {
        storyboard,
        stylePreset: lastGenerateOptions?.stylePreset,
      });
      set({
        storyboard: result.storyboard,
        sceneCompositions: result.compositions,
        serverScriptId: scriptId,
        storyboardServerOutOfSync: false,
      });

      const activeComposition = result.compositions[activeSceneIndex];
      if (activeComposition) {
        const engine = new TimelineEngine(activeComposition);
        get().initEngine(engine);
      }
      get().addToast('Storyboard synced to server', 'success');
    } catch (err) {
      console.error('[Studio] syncStoryboardToServer failed:', err);
      set({ storyboardServerOutOfSync: true });
      get().addToast('Storyboard sync failed', 'error');
    } finally {
      set({ storyboardSyncing: false });
    }
  },

  generateSceneVisuals: async (mode: GenerationMode) => {
    const { storyboard, serverScriptId } = get();
    if (!storyboard?.scenes.length) return;

    // Ensure a script ID exists (save to server if needed)
    let scriptId = serverScriptId;
    if (!scriptId) {
      scriptId = await get().saveScriptToServer();
    }
    if (!scriptId) {
      console.warn('[Studio] Cannot generate visuals — no server script ID');
      return;
    }

    set({ generationPending: true, generationRetryCount: 0, generationProgressMessage: 'Starting scene generation…' });
    try {
      const scenes = storyboard.scenes.map((scene) => ({
        index: scene.index,
        prompt: scene.promptText || scene.description || scene.title,
      }));

      const batch = await generationApi.generateScenes({ scriptId, scenes, mode });
      const finalAssets = await pollUntil(
        () => get().pollGeneratedAssets(),
        (allAssets) => {
          const batchAssets = allAssets.filter((asset) => batch.assetIds.includes(asset.id));
          return batchAssets.length === batch.assetIds.length && batchAssets.every((asset) => isTerminalAssetStatus(asset.status));
        },
        {
          maxAttempts: GENERATION_POLL_MAX_ATTEMPTS,
          initialIntervalMs: GENERATION_POLL_INITIAL_MS,
          maxIntervalMs: GENERATION_POLL_MAX_MS,
          backoffFactor: 1.35,
          retryOnError: true,
          onTick: ({ attempt, value }) => {
            const known = value?.filter((asset) => batch.assetIds.includes(asset.id)) ?? [];
            const completed = known.filter((asset) => asset.status === 'completed').length;
            const failed = known.filter((asset) => asset.status === 'failed').length;
            set({
              generationRetryCount: attempt,
              generationProgressMessage: `Generating scene assets… ${completed}/${batch.assetIds.length} completed${failed > 0 ? `, ${failed} failed` : ''}`,
            });
          },
        },
      );

      const batchAssets = finalAssets.filter((asset) => batch.assetIds.includes(asset.id));
      const failed = batchAssets.filter((asset) => asset.status === 'failed').length;
      if (failed > 0) {
        get().addToast(`Scene generation completed with ${failed} failed item(s)`, 'warning');
      } else {
        get().addToast(`Scene generation completed (${batchAssets.length} assets)`, 'success');
      }
    } catch (err) {
      console.error('[Studio] generateSceneVisuals failed:', err);
      get().addToast('Scene generation timed out or failed. You can retry failed items.', 'error');
    } finally {
      set({ generationPending: false, generationProgressMessage: null });
    }
  },

  pollGeneratedAssets: async () => {
    const { serverScriptId } = get();
    if (!serverScriptId) return [];
    try {
      const assets = await generationApi.getSceneAssets(serverScriptId);
      set({ generatedSceneAssets: assets });
      return assets;
    } catch {
      // Server unavailable — keep existing state
      return get().generatedSceneAssets;
    }
  },

  generateNarration: async () => {
    const { script, serverScriptId } = get();
    const text = script ? `${script.hook} ${script.callToAction}` : '';
    if (!text.trim()) return;

    let scriptId = serverScriptId;
    if (!scriptId) scriptId = await get().saveScriptToServer();
    if (!scriptId) return;

    try {
      await generationApi.generateTTS(scriptId, text);
      await get().pollGeneratedAssets();
    } catch (err) {
      console.warn('[Studio] generateNarration failed:', err);
    }
  },

  startServerRender: async (options) => {
    const { engine } = get();
    if (!engine) return;

    const projectId = await get().ensureProjectId();
    const scriptId = get().serverScriptId ?? undefined;

    // Request browser notification permission the first time the user renders
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => null);
    }

    set({ renderJobStatus: 'queued', renderJobProgress: 0, renderOutputUrl: null });

    const unsub = renderSession.subscribe(() => {
      const snap = renderSession.snapshot;
      set({
        renderState: snap,
        renderJobProgress: snap.progress,
        renderJobStatus: snap.status === 'completed' ? 'completed'
          : snap.status === 'failed' ? 'failed'
          : snap.status === 'idle' ? 'idle'
          : 'running',
        renderOutputUrl: snap.outputPath,
      });
    });

    try {
      const outputPath = await renderSession.renderOnServer(
        engine.composition,
        projectId,
        scriptId,
        options,
      );
      set({ renderOutputUrl: outputPath, renderJobStatus: 'completed' });
      get().addToast('Render complete! Ready to download.', 'success');
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Video render complete', {
            body: 'Your video is ready to download.',
            icon: '/favicon.ico',
          });
        } catch { /* non-blocking */ }
      }
    } catch (err) {
      console.error('[Studio] startServerRender failed:', err);
      set({ renderJobStatus: 'failed' });
      get().addToast('Render failed — please retry', 'error');
    } finally {
      unsub();
      set({ renderState: renderSession.snapshot });
    }
  },

  startPartialRenderForScene: async (sceneIndex) => {
    const { sceneCompositions } = get();
    const composition = sceneCompositions[sceneIndex];
    if (!composition) return;

    const projectId = await get().ensureProjectId();
    const scriptId = get().serverScriptId ?? undefined;

    set({ renderJobStatus: 'queued', renderJobProgress: 0, renderOutputUrl: null });

    const unsub = renderSession.subscribe(() => {
      const snap = renderSession.snapshot;
      set({
        renderState: snap,
        renderJobProgress: snap.progress,
        renderJobStatus: snap.status === 'completed' ? 'completed'
          : snap.status === 'failed' ? 'failed'
          : snap.status === 'idle' ? 'idle'
          : 'running',
        renderOutputUrl: snap.outputPath,
      });
    });

    try {
      const outputPath = await renderSession.renderPartialOnServer(
        composition,
        projectId,
        {
          scriptId,
          sceneIndex,
        },
      );
      set({ renderOutputUrl: outputPath, renderJobStatus: 'completed' });
      get().addToast(`Partial render complete (scene ${sceneIndex + 1})`, 'success');
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(`Scene ${sceneIndex + 1} render complete`, {
            body: 'Your partial render is ready to download.',
            icon: '/favicon.ico',
          });
        } catch { /* non-blocking */ }
      }
    } catch (err) {
      console.error('[Studio] startPartialRenderForScene failed:', err);
      set({ renderJobStatus: 'failed' });
      get().addToast('Partial render failed — please retry', 'error');
    } finally {
      unsub();
      set({ renderState: renderSession.snapshot });
    }
  },

  startPartialRenderForActiveScene: async () => {
    const { activeSceneIndex } = get();
    await get().startPartialRenderForScene(activeSceneIndex);
  },

  setBgmTrack: (url) => set({ bgmTrack: url }),

  loadScriptById: async (scriptId: string) => {
    try {
      const record = await scriptsApi.get(scriptId);
      if (record.status !== 'completed') return;

      const scriptObj = record.scriptJson ? (JSON.parse(record.scriptJson) as ReturnType<typeof JSON.parse>) : null;
      const storyboardObj = record.storyboardJson ? (JSON.parse(record.storyboardJson) as ReturnType<typeof JSON.parse>) : null;
      const compositionsObj: SceneComposition[] = record.compositionsJson
        ? (JSON.parse(record.compositionsJson) as SceneComposition[])
        : [];

      if (compositionsObj.length > 0) {
        const newEngine = new TimelineEngine(compositionsObj[0]!);
        get().initEngine(newEngine);
      }
      set({
        sceneCompositions: compositionsObj,
        storyboard: storyboardObj,
        script: scriptObj,
        serverScriptId: scriptId,
        storyboardServerOutOfSync: false,
        activeSceneIndex: 0,
        workflowStatus: 'completed',
        activePanel: compositionsObj.length > 0 ? 'storyboard' : 'script',
      });
      get().addToast('✓ 已加载迭代后的剧本', 'success');
    } catch (err) {
      console.error('[Studio] loadScriptById failed:', err);
      get().addToast('Failed to load iterated script', 'error');
    }
  },

  applyClipPlan: (clips) => {
    const { storyboard, updateStoryboardScene } = get();
    if (!storyboard) return;
    for (const clip of clips) {
      if (clip.sceneIndex >= 0 && clip.sceneIndex < storyboard.scenes.length) {
        updateStoryboardScene(clip.sceneIndex, {
          durationInFrames: clip.durationFrames,
          ...(clip.transition !== 'cut' ? { transition: clip.transition } : {}),
        });
      }
    }
    if (clips.length > 0) {
      set({ storyboardServerOutOfSync: true, activePanel: 'storyboard' });
    }
  },

  addToast: (message, type = 'info', options) => {
    const id = crypto.randomUUID();
    set((s) => ({
      toasts: [
        ...s.toasts,
        {
          id,
          message,
          type,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
          durationMs: options?.durationMs,
        },
      ],
    }));
  },

  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  retrySceneAsset: async (assetId) => {
    const { serverScriptId } = get();
    try {
      await generationApi.retryAsset(assetId);
      // Optimistically reset the asset's status to 'pending'
      set((s) => ({
        generatedSceneAssets: s.generatedSceneAssets.map((a) =>
          a.id === assetId
            ? { ...a, status: 'pending' as const, errorMessage: null }
            : a,
        ),
      }));
      set({ generationProgressMessage: 'Retrying failed asset…' });
      // Poll until the target asset reaches terminal state.
      if (serverScriptId) {
        await pollUntil(
          () => get().pollGeneratedAssets(),
          (allAssets) => {
            const target = allAssets.find((a) => a.id === assetId);
            return !!target && isTerminalAssetStatus(target.status);
          },
          {
            maxAttempts: RETRY_POLL_MAX_ATTEMPTS,
            initialIntervalMs: 1000,
            maxIntervalMs: 5000,
            backoffFactor: 1.3,
            retryOnError: true,
          },
        );
        const target = get().generatedSceneAssets.find((a) => a.id === assetId);
        if (target?.status === 'completed') {
          get().addToast('Asset retry completed successfully', 'success');
        } else if (target?.status === 'failed') {
          get().addToast('Asset retry failed again', 'warning');
        }
      }
    } catch (err) {
      console.error('[Studio] retrySceneAsset failed:', err);
      get().addToast('Retry failed or timed out', 'error');
    } finally {
      set({ generationProgressMessage: null });
    }
  },

  setViralHint: (hint) => set({ viralHint: hint }),
}));
