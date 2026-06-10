'use client';

import React, { useState } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { scriptsApi } from '@/lib/api';
import { SceneCard } from './scene-card';
import type { StoryboardScene } from './scene-card';

const STYLE_PRESETS = [
  '暗黑风格',
  '夏日清爽',
  '奢华精致',
  '科技感',
  '治愈温暖',
  '复古胶片',
  '极简白',
  '霓虹赛博',
] as const;

interface QuickStyleSectionProps {
  scriptId: string;
  sceneCount: number;
  onApplied: (scenes: Array<{ index: number; promptText: string }>) => void;
}

const QuickStyleSection: React.FC<QuickStyleSectionProps> = ({ scriptId, sceneCount, onApplied }) => {
  const [selectedPreset, setSelectedPreset] = useState('');
  const [customStyle, setCustomStyle] = useState('');
  const [applying, setApplying] = useState(false);
  const addToast = useStudioStore((s) => s.addToast);

  const effectiveStyle = customStyle.trim() || selectedPreset;

  const handleApply = async () => {
    if (!effectiveStyle || applying) return;
    setApplying(true);
    try {
      const result = await scriptsApi.restyle(scriptId, { style: effectiveStyle });
      onApplied(result.storyboard.scenes);
      addToast(`已将 ${result.scenesRestyled} 个分镜切换为「${effectiveStyle}」风格`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '风格切换失败';
      addToast(msg, 'error');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="rounded-lg border border-studio-border bg-studio-surface p-2.5 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-[9px] font-semibold text-studio-muted uppercase tracking-wider">
          🎨 快速换风格
        </h3>
        <span className="text-[9px] text-studio-muted">{sceneCount} 个分镜</span>
      </div>

      <div className="flex flex-wrap gap-1">
        {STYLE_PRESETS.map((preset) => (
          <button
            key={preset}
            onClick={() => { setSelectedPreset(preset); setCustomStyle(''); }}
            className={`text-[9px] px-1.5 py-0.5 rounded-full border transition-colors ${
              selectedPreset === preset && !customStyle
                ? 'border-studio-accent bg-studio-accent/20 text-studio-accent'
                : 'border-studio-border text-studio-muted hover:text-studio-text hover:border-studio-accent/50'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      <input
        type="text"
        placeholder="或输入自定义风格…"
        value={customStyle}
        onChange={(e) => { setCustomStyle(e.target.value); setSelectedPreset(''); }}
        className="w-full text-[10px] bg-studio-bg border border-studio-border rounded px-2 py-1 text-studio-text placeholder-studio-muted/50 focus:outline-none focus:border-studio-accent"
      />

      <button
        onClick={() => void handleApply()}
        disabled={!effectiveStyle || applying}
        className="w-full py-1 text-[10px] font-medium rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
      >
        {applying ? '切换中…' : '应用到全部分镜'}
      </button>
    </div>
  );
};

export const StoryboardView: React.FC = () => {
  const storyboard = useStudioStore((s) => s.storyboard);
  const sceneCompositions = useStudioStore((s) => s.sceneCompositions);
  const activeSceneIndex = useStudioStore((s) => s.activeSceneIndex);
  const workflowStatus = useStudioStore((s) => s.workflowStatus);
  const loadScene = useStudioStore((s) => s.loadScene);
  const updateStoryboardScene = useStudioStore((s) => s.updateStoryboardScene);
  const insertStoryboardSceneAfter = useStudioStore((s) => s.insertStoryboardSceneAfter);
  const removeStoryboardScene = useStudioStore((s) => s.removeStoryboardScene);
  const moveStoryboardScene = useStudioStore((s) => s.moveStoryboardScene);
  const storyboardServerOutOfSync = useStudioStore((s) => s.storyboardServerOutOfSync);
  const storyboardSyncing = useStudioStore((s) => s.storyboardSyncing);
  const syncStoryboardToServer = useStudioStore((s) => s.syncStoryboardToServer);
  const startPartialRenderForActiveScene = useStudioStore((s) => s.startPartialRenderForActiveScene);
  const startPartialRenderForScene = useStudioStore((s) => s.startPartialRenderForScene);
  const renderJobStatus = useStudioStore((s) => s.renderJobStatus);
  const rebuildSceneComposition = useStudioStore((s) => s.rebuildSceneComposition);
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dropSlotIndex, setDropSlotIndex] = useState<number | null>(null);

  const clearDragState = () => {
    setDragFromIndex(null);
    setDropSlotIndex(null);
  };

  const handleDropAtSlot = async (slotIndex: number) => {
    if (dragFromIndex == null) {
      clearDragState();
      return;
    }

    const totalScenes = storyboard?.scenes.length ?? 0;
    if (totalScenes <= 1) {
      clearDragState();
      return;
    }

    const clampedSlot = Math.max(0, Math.min(slotIndex, totalScenes));
    let toIndex = dragFromIndex < clampedSlot ? clampedSlot - 1 : clampedSlot;
    toIndex = Math.max(0, Math.min(toIndex, totalScenes - 1));

    if (dragFromIndex === toIndex) {
      clearDragState();
      return;
    }
    await moveStoryboardScene(dragFromIndex, toIndex);
    clearDragState();
  };

  const renderDropSlot = (slotIndex: number) => {
    const active = dragFromIndex != null && dropSlotIndex === slotIndex;
    return (
      <div
        key={`drop-slot-${slotIndex}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setDropSlotIndex(slotIndex);
        }}
        onDrop={(e) => {
          e.preventDefault();
          void handleDropAtSlot(slotIndex);
        }}
        className={`transition-all ${
          active ? 'h-2 bg-sky-500/60 rounded' : 'h-1 bg-transparent'
        }`}
      />
    );
  };

  if (workflowStatus === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3">
        <div className="w-6 h-6 border-2 border-studio-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-studio-muted">Generating storyboard...</p>
      </div>
    );
  }

  if (!storyboard || sceneCompositions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2 text-center px-4">
        <span className="text-2xl opacity-30">🎬</span>
        <p className="text-xs text-studio-muted">
          No storyboard yet. Use the AI panel to generate a video.
        </p>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
          Storyboard
        </h3>
        <span className="text-[10px] text-studio-muted">
          {sceneCompositions.length} scenes
        </span>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => startPartialRenderForActiveScene()}
          disabled={renderJobStatus === 'queued' || renderJobStatus === 'running'}
          className="text-[10px] px-2 py-1 rounded border border-cyan-700/50 text-cyan-300 hover:bg-cyan-900/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {renderJobStatus === 'queued' || renderJobStatus === 'running'
            ? 'Partial Rendering...'
            : 'Partial Render Active Scene'}
        </button>
      </div>

      {(storyboardServerOutOfSync || storyboardSyncing) && (
        <div className="rounded border border-amber-700/40 bg-amber-900/20 px-2 py-1.5 flex items-center justify-between gap-2">
          <span className="text-[10px] text-amber-200">
            {storyboardSyncing
              ? 'Syncing storyboard to server...'
              : 'Local edits are not synced to server'}
          </span>
          <button
            onClick={() => syncStoryboardToServer()}
            disabled={storyboardSyncing}
            className="text-[10px] px-2 py-0.5 rounded border border-amber-600/50 text-amber-200 hover:bg-amber-800/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {storyboardSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      )}

      <div className="space-y-2">
        {renderDropSlot(0)}
        {storyboard.scenes.map((scene: StoryboardScene, index: number) => (
          <React.Fragment key={scene.index}>
            <SceneCard
              scene={scene}
              composition={sceneCompositions[index]}
              isActive={activeSceneIndex === index}
              isDragSource={dragFromIndex === index}
              onClick={() => loadScene(index)}
              onDragStart={() => {
                setDragFromIndex(index);
                setDropSlotIndex(index);
              }}
              onDragEnd={clearDragState}
              onEdit={(patch) => updateStoryboardScene(index, patch)}
              onInsertAfter={() => insertStoryboardSceneAfter(index)}
              onDelete={() => removeStoryboardScene(index)}
              canDelete={storyboard.scenes.length > 1}
              onMoveUp={() => moveStoryboardScene(index, index - 1)}
              onMoveDown={() => moveStoryboardScene(index, index + 1)}
              canMoveUp={index > 0}
              canMoveDown={index < storyboard.scenes.length - 1}
              onPartialRender={() => startPartialRenderForScene(index)}
              onRebuild={(mode) => rebuildSceneComposition(index, { mode })}
            />
            {renderDropSlot(index + 1)}
          </React.Fragment>
        ))}
      </div>

      {serverScriptId && (
        <QuickStyleSection
          scriptId={serverScriptId}
          sceneCount={storyboard.scenes.length}
          onApplied={(scenes) => {
            for (const s of scenes) {
              const localIndex = storyboard.scenes.findIndex((sc) => sc.index === s.index);
              if (localIndex >= 0) {
                updateStoryboardScene(localIndex, { promptText: s.promptText });
              }
            }
          }}
        />
      )}
    </div>
  );
};

