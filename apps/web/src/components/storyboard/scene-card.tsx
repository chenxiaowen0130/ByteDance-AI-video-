'use client';

import React, { useState } from 'react';
import type { SceneComposition } from 'shared';
import type { StoryboardGenerationOutput } from 'agent-core/client';

export type StoryboardScene = StoryboardGenerationOutput['scenes'][number];

interface SceneCardProps {
  scene: StoryboardScene;
  composition?: SceneComposition;
  isActive: boolean;
  isDragSource?: boolean;
  onClick: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  /** Called when user edits scene fields and clicks Apply */
  onEdit?: (patch: Partial<StoryboardScene>) => void;
  onInsertAfter?: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onPartialRender?: () => void;
  /** Called to rebuild the composition from edited scene data */
  onRebuild?: (mode?: 'full' | 'visual-only') => void;
}

export const SceneCard: React.FC<SceneCardProps> = ({
  scene,
  composition,
  isActive,
  isDragSource,
  onClick,
  onDragStart,
  onDragEnd,
  onEdit,
  onInsertAfter,
  onDelete,
  canDelete,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  onPartialRender,
  onRebuild,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<StoryboardScene>>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const durationSec = composition
    ? Math.round((composition.durationInFrames / 30) * 10) / 10
    : Math.round((scene.durationInFrames / 30) * 10) / 10;

  const nodeCount = composition ? Object.keys(composition.nodes).length : 0;

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft({
      title: scene.title,
      description: scene.description,
      promptText: scene.promptText,
      cameraMotion: scene.cameraMotion,
      transition: scene.transition,
      durationInFrames: scene.durationInFrames,
      narration: scene.narration ?? '',
    });
    setEditing(true);
    setExpanded(true);
  };

  const applyEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit?.(draft);
    setEditing(false);
  };

  const cancelEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(false);
    setDraft({});
  };

  const rebuild = (e: React.MouseEvent, mode: 'full' | 'visual-only' = 'full') => {
    e.stopPropagation();
    onRebuild?.(mode);
  };

  const toggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!editing) setExpanded((v) => !v);
  };

  const triggerDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onDelete || !canDelete) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      setTimeout(() => setConfirmingDelete(false), 2200);
      return;
    }
    setConfirmingDelete(false);
    onDelete();
  };

  const handleHeaderKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (editing) return;
    if (!(e.ctrlKey && e.shiftKey)) return;

    if (e.key === 'ArrowUp' && onMoveUp && canMoveUp) {
      e.preventDefault();
      e.stopPropagation();
      onMoveUp();
      return;
    }

    if (e.key === 'ArrowDown' && onMoveDown && canMoveDown) {
      e.preventDefault();
      e.stopPropagation();
      onMoveDown();
    }
  };

  const displayTitle = (editing ? draft.title : scene.title) ?? scene.title;

  return (
    <div
      className={`group rounded border transition-all ${
        isActive
          ? 'border-studio-accent bg-studio-accent/10'
          : 'border-studio-border bg-studio-bg hover:border-studio-accent/50'
      }`}
    >
      {/* Header row — always visible */}
      <button
        onClick={onClick}
        onKeyDown={handleHeaderKeyDown}
        title="Ctrl+Shift+ArrowUp/ArrowDown to reorder"
        className={`w-full text-left p-2.5 ${isDragSource ? 'opacity-60' : ''}`}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                isActive
                  ? 'bg-studio-accent text-white'
                  : 'bg-studio-surface text-studio-muted'
              }`}
            >
              {scene.index + 1}
            </span>
            {editing ? (
              <input
                className="flex-1 bg-studio-surface border border-studio-accent/50 rounded px-1.5 py-0.5 text-xs text-studio-text focus:outline-none"
                value={draft.title ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="text-xs font-medium text-studio-text truncate">
                {displayTitle}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-1">
            <span className="text-[9px] text-studio-muted">{durationSec}s</span>
            {nodeCount > 0 && (
              <span className="text-[9px] text-studio-muted">· {nodeCount}</span>
            )}
            {onDragStart && (
              <span
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(scene.index));
                  onDragStart();
                }}
                onDragEnd={(e) => {
                  e.stopPropagation();
                  onDragEnd?.();
                }}
                className="text-[10px] px-1 py-0.5 rounded border border-studio-border/60 text-studio-muted hover:text-studio-text cursor-grab active:cursor-grabbing opacity-35 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                title="Drag to reorder"
                aria-grabbed={isDragSource ? 'true' : 'false'}
              >
                ⋮⋮
              </span>
            )}
            {/* Expand / Edit buttons */}
            <button
              onClick={startEdit}
              className="text-[9px] px-1 py-0.5 rounded hover:bg-studio-surface text-studio-muted hover:text-studio-text transition-colors"
              title="Edit scene"
            >
              ✏
            </button>
            <button
              onClick={toggleExpand}
              className="text-[9px] px-1 py-0.5 rounded hover:bg-studio-surface text-studio-muted hover:text-studio-text transition-colors"
              title={expanded ? 'Collapse' : 'Expand'}
            >
              {expanded ? '▲' : '▼'}
            </button>
            {onInsertAfter && (
              <button
                onClick={(e) => { e.stopPropagation(); onInsertAfter(); }}
                className="text-[9px] px-1 py-0.5 rounded hover:bg-studio-surface text-studio-muted hover:text-studio-text transition-colors"
                title="Insert scene after"
              >
                +
              </button>
            )}
            {onMoveUp && (
              <button
                onClick={(e) => { e.stopPropagation(); onMoveUp(); }}
                disabled={!canMoveUp}
                className="text-[9px] px-1 py-0.5 rounded hover:bg-studio-surface text-studio-muted hover:text-studio-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Move scene up"
              >
                ↑
              </button>
            )}
            {onMoveDown && (
              <button
                onClick={(e) => { e.stopPropagation(); onMoveDown(); }}
                disabled={!canMoveDown}
                className="text-[9px] px-1 py-0.5 rounded hover:bg-studio-surface text-studio-muted hover:text-studio-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Move scene down"
              >
                ↓
              </button>
            )}
            {onDelete && (
              <button
                onClick={triggerDelete}
                className="text-[9px] px-1 py-0.5 rounded hover:bg-red-900/20 text-red-300 hover:text-red-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title={confirmingDelete ? 'Click again to confirm delete' : 'Delete scene'}
                disabled={!canDelete}
              >
                {confirmingDelete ? 'Confirm' : '🗑'}
              </button>
            )}
          </div>
        </div>

        {/* Description — always visible */}
        {!editing && scene.description && (
          <p className="text-[10px] text-studio-muted leading-relaxed line-clamp-2">
            {scene.description}
          </p>
        )}

        {/* Tags row */}
        {!editing && (
          <div className="flex items-center gap-1 mt-1.5 flex-wrap">
            {scene.cameraMotion && <Tag label={scene.cameraMotion} color="blue" />}
            {scene.transition && <Tag label={scene.transition} color="purple" />}
            {scene.narration && (
              <span className="text-[9px] text-studio-muted" title={scene.narration}>🎙️</span>
            )}
          </div>
        )}
      </button>

      {/* Expanded / editing panel */}
      {expanded && (
        <div
          className="px-2.5 pb-2.5 pt-0 border-t border-studio-border/50 space-y-2"
          onClick={(e) => e.stopPropagation()}
        >
          {editing ? (
            <>
              {/* Description */}
              <label className="block">
                <span className="text-[9px] text-studio-muted uppercase tracking-wider">Description</span>
                <textarea
                  rows={2}
                  className="mt-0.5 w-full bg-studio-surface border border-studio-border rounded px-2 py-1 text-[11px] text-studio-text focus:outline-none focus:border-studio-accent resize-none"
                  value={draft.description ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                />
              </label>
              {/* Prompt text */}
              <label className="block">
                <span className="text-[9px] text-studio-muted uppercase tracking-wider">Visual Prompt</span>
                <textarea
                  rows={2}
                  className="mt-0.5 w-full bg-studio-surface border border-studio-border rounded px-2 py-1 text-[11px] text-studio-text focus:outline-none focus:border-studio-accent resize-none"
                  value={draft.promptText ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, promptText: e.target.value }))}
                />
              </label>
              {/* Camera + Transition row */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[9px] text-studio-muted uppercase tracking-wider">Camera</span>
                  <input
                    className="mt-0.5 w-full bg-studio-surface border border-studio-border rounded px-2 py-1 text-[11px] text-studio-text focus:outline-none focus:border-studio-accent"
                    value={draft.cameraMotion ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, cameraMotion: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="text-[9px] text-studio-muted uppercase tracking-wider">Transition</span>
                  <input
                    className="mt-0.5 w-full bg-studio-surface border border-studio-border rounded px-2 py-1 text-[11px] text-studio-text focus:outline-none focus:border-studio-accent"
                    value={draft.transition ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, transition: e.target.value }))}
                  />
                </label>
              </div>
              {/* Duration slider */}
              <label className="block">
                <span className="flex justify-between text-[9px] text-studio-muted uppercase tracking-wider">
                  <span>Duration</span>
                  <span className="tabular-nums normal-case font-normal">
                    {(((draft.durationInFrames ?? scene.durationInFrames) / 30) ).toFixed(1)}s
                  </span>
                </span>
                <input
                  type="range"
                  min={15}
                  max={180}
                  step={5}
                  value={draft.durationInFrames ?? scene.durationInFrames}
                  onChange={(e) => setDraft((d) => ({ ...d, durationInFrames: parseInt(e.target.value) }))}
                  className="mt-0.5 w-full accent-blue-500"
                />
                <div className="flex justify-between text-[9px] text-studio-muted mt-0.5">
                  <span>0.5s</span><span>3s</span><span>6s</span>
                </div>
              </label>
              {/* Narration */}
              <label className="block">
                <span className="text-[9px] text-studio-muted uppercase tracking-wider">🎙️ 台词 / Narration</span>
                <textarea
                  rows={2}
                  placeholder="Per-scene voiceover script (used by TTS)"
                  className="mt-0.5 w-full bg-studio-surface border border-studio-border rounded px-2 py-1 text-[11px] text-studio-text focus:outline-none focus:border-studio-accent resize-none placeholder-studio-muted/50"
                  value={draft.narration ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, narration: e.target.value }))}
                />
              </label>
              {/* Action buttons */}
              <div className="flex gap-1.5 pt-1">
                <button
                  onClick={applyEdit}
                  className="flex-1 py-1 text-[10px] rounded bg-studio-accent text-white hover:opacity-80 transition-opacity"
                >
                  Apply
                </button>
                {onRebuild && (
                  <button
                    onClick={(e) => { applyEdit(e); setTimeout(() => rebuild(e, 'full'), 50); }}
                    className="flex-1 py-1 text-[10px] rounded bg-blue-700/70 text-white hover:opacity-80 transition-opacity"
                  >
                    Apply & Rebuild
                  </button>
                )}
                {onRebuild && (
                  <button
                    onClick={(e) => { applyEdit(e); setTimeout(() => rebuild(e, 'visual-only'), 50); }}
                    className="flex-1 py-1 text-[10px] rounded border border-blue-700/50 text-blue-400 hover:bg-blue-900/30 transition-colors"
                  >
                    Visual Rebuild
                  </button>
                )}
                <button
                  onClick={cancelEdit}
                  className="px-2 py-1 text-[10px] rounded border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Read-only expanded details */}
              {scene.promptText && (
                <div>
                  <span className="text-[9px] text-studio-muted uppercase tracking-wider">Visual Prompt</span>
                  <p className="text-[10px] text-studio-text leading-relaxed mt-0.5">{scene.promptText}</p>
                </div>
              )}
              {scene.narration && (
                <div>
                  <span className="text-[9px] text-studio-muted uppercase tracking-wider">🎙️ 台词 / Narration</span>
                  <p className="text-[10px] text-studio-text leading-relaxed mt-0.5 italic">{scene.narration}</p>
                </div>
              )}
              <div className="flex gap-1.5">
                <button
                  onClick={startEdit}
                  className="flex-1 py-1 text-[10px] rounded border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
                >
                  ✏ Edit Scene
                </button>
                {onInsertAfter && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onInsertAfter(); }}
                    className="flex-1 py-1 text-[10px] rounded border border-studio-border text-studio-muted hover:text-studio-text transition-colors"
                  >
                    + After
                  </button>
                )}
                {onDelete && (
                  <button
                    onClick={triggerDelete}
                    disabled={!canDelete}
                    className="flex-1 py-1 text-[10px] rounded border border-red-700/50 text-red-300 hover:bg-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {confirmingDelete ? 'Confirm Delete' : 'Delete'}
                  </button>
                )}
                {onMoveUp && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onMoveUp(); }}
                    disabled={!canMoveUp}
                    className="flex-1 py-1 text-[10px] rounded border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    ↑ Up
                  </button>
                )}
                {onMoveDown && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onMoveDown(); }}
                    disabled={!canMoveDown}
                    className="flex-1 py-1 text-[10px] rounded border border-studio-border text-studio-muted hover:text-studio-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    ↓ Down
                  </button>
                )}
                {onRebuild && (
                  <button
                    onClick={(e) => rebuild(e, 'full')}
                    className="flex-1 py-1 text-[10px] rounded border border-blue-700/50 text-blue-400 hover:bg-blue-900/30 transition-colors"
                  >
                    ↻ Rebuild
                  </button>
                )}
                {onRebuild && (
                  <button
                    onClick={(e) => rebuild(e, 'visual-only')}
                    className="flex-1 py-1 text-[10px] rounded border border-blue-700/30 text-blue-300 hover:bg-blue-900/20 transition-colors"
                  >
                    🎨 Visual Only
                  </button>
                )}
                {onPartialRender && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onPartialRender(); }}
                    className="flex-1 py-1 text-[10px] rounded border border-cyan-700/50 text-cyan-300 hover:bg-cyan-900/20 transition-colors"
                  >
                    ⚡ Partial Render
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

function Tag({ label, color }: { label: string; color: 'blue' | 'purple' | 'green' }) {
  const colorMap = {
    blue: 'bg-blue-900/40 text-blue-300',
    purple: 'bg-purple-900/40 text-purple-300',
    green: 'bg-green-900/40 text-green-300',
  };
  return (
    <span className={`text-[9px] px-1 py-0.5 rounded ${colorMap[color]}`}>{label}</span>
  );
}

