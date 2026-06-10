'use client';

import React, { useEffect, useState } from 'react';
import { useStudioStore, type PanelId } from '@/stores/studio-store';
import { renderSession } from '@/runtime/render-session';
import { assetRuntime } from '@/runtime/asset-runtime';
import { ExportPanel } from '@/components/export/export-panel';
import { useAuthStore } from '@/stores/auth-store';
import { authClient } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';

const PANELS: Array<{ id: PanelId; label: string; icon: string }> = [
  { id: 'assets',     label: 'Assets',    icon: '📁' },
  { id: 'inspector',  label: 'Inspector', icon: '🔍' },
  { id: 'workflow',   label: 'AI',        icon: '⚡' },
  { id: 'storyboard', label: 'Scenes',    icon: '🎬' },
  { id: 'script',     label: 'Script',    icon: '📝' },
  { id: 'creation',   label: 'Create',    icon: '🎥' },
  { id: 'dashboard',  label: 'Dashboard', icon: '📊' },
  { id: 'viral',      label: 'Viral DNA', icon: '🔥' },
  { id: 'coldstart',  label: 'Cold Start', icon: '🚀' },
  { id: 'compliance', label: 'Compliance', icon: '🛡️' },
  { id: 'tts',        label: 'TTS 配音', icon: '🎤' },
  { id: 'bgm',        label: 'BGM 配乐', icon: '🎵' },
  { id: 'clip',       label: '智能剪辑', icon: '✂️' },
  { id: 'tasks',      label: '任务进度', icon: '⏱️' },
];

export const StudioLayout: React.FC<{
  preview: React.ReactNode;
  timeline: React.ReactNode;
  inspector: React.ReactNode;
  workflow: React.ReactNode;
  assets: React.ReactNode;
  storyboard: React.ReactNode;
  script: React.ReactNode;
  creation: React.ReactNode;
  dashboard: React.ReactNode;
  viral: React.ReactNode;
  coldstart: React.ReactNode;
  compliance: React.ReactNode;
  tts: React.ReactNode;
  bgm: React.ReactNode;
  clip: React.ReactNode;
  tasks: React.ReactNode;
}> = ({ preview, timeline, inspector, workflow, assets, storyboard, script, creation, dashboard, viral, coldstart, compliance, tts, bgm, clip, tasks }) => {
  const { activePanel, setActivePanel, renderState } = useStudioStore();
  const [showExport, setShowExport] = useState(false);
  /** Mobile-only: whether the panel drawer is open */
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Subscribe to render session updates
  React.useEffect(() => {
    const unsub = renderSession.subscribe(() => {
      useStudioStore.setState({ renderState: renderSession.snapshot });
    });
    return unsub;
  }, []);

  // Initialize asset runtime listener
  useEffect(() => {
    const unsub = assetRuntime.subscribe(() => {
      useStudioStore.setState({ assets: assetRuntime.allAssets });
    });
    return unsub;
  }, []);

  const renderPanel = () => {
    switch (activePanel) {
      case 'inspector':  return inspector;
      case 'workflow':   return workflow;
      case 'assets':     return assets;
      case 'storyboard': return storyboard;
      case 'script':     return script;
      case 'creation':   return creation;
      case 'dashboard':  return dashboard;
      case 'viral':      return viral;
      case 'coldstart':  return coldstart;
      case 'compliance': return compliance;
      case 'tts':        return tts;
      case 'bgm':        return bgm;
      case 'clip':       return clip;
      case 'tasks':      return tasks;
      default:           return inspector;
    }
  };

  const activePanelMeta = PANELS.find((p) => p.id === activePanel);

  /** Open a panel from the mobile nav bar */
  const openMobilePanel = (id: PanelId) => {
    setActivePanel(id);
    setDrawerOpen(true);
  };

  return (
    // h-dvh handles mobile browser chrome (address bar) correctly
    <div className="h-dvh w-screen flex flex-col bg-studio-bg text-studio-text overflow-hidden">
      <TopToolbar onExport={() => setShowExport(true)} />

      {/* ── Main work area ─────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* Preview + timeline column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Preview */}
          <div className="flex-1 bg-black flex items-center justify-center min-h-0">
            {preview}
          </div>

          {/* Status bar — hidden on small screens to save vertical space */}
          <div className="hidden sm:flex h-6 border-t border-studio-border bg-studio-surface items-center px-3 shrink-0">
            <span className="text-[10px] text-studio-muted">Preview · 30 FPS · Remotion Player</span>
          </div>

          {/* Timeline — hidden on mobile (too complex; accessible via Scenes panel) */}
          <div className="hidden md:block h-48 border-t border-studio-border shrink-0">
            {timeline}
          </div>
        </div>

        {/* ── Desktop / tablet right panel ───────────────────────────
            Shown on md+ screens as a fixed-width sidebar               */}
        <div className="hidden md:flex md:w-64 lg:w-80 border-l border-studio-border flex-col bg-studio-surface">
          {/* Panel tabs */}
          <div className="flex border-b border-studio-border overflow-x-auto shrink-0">
            {PANELS.map((p) => (
              <button
                key={p.id}
                onClick={() => setActivePanel(p.id)}
                title={p.label}
                className={`flex-1 px-2 py-2 text-[10px] font-medium transition-colors whitespace-nowrap ${
                  activePanel === p.id
                    ? 'text-studio-accent border-b-2 border-studio-accent bg-studio-bg/30'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {p.icon}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto">{renderPanel()}</div>
          {/* Render progress bar */}
          {renderSession.isActive && (
            <div className="h-1 bg-studio-bg shrink-0">
              <div
                className="h-full bg-studio-accent transition-all duration-300"
                style={{ width: `${renderState.progress * 100}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile bottom nav bar ──────────────────────────────────────
          Replaces the sidebar on small screens. Each icon opens the
          corresponding panel in the drawer above.                       */}
      <nav className="md:hidden flex items-center h-14 border-t border-studio-border bg-studio-surface shrink-0">
        {PANELS.map((p) => (
          <button
            key={p.id}
            onClick={() => openMobilePanel(p.id)}
            title={p.label}
            className={`flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[9px] transition-colors ${
              drawerOpen && activePanel === p.id
                ? 'text-studio-accent'
                : 'text-studio-muted hover:text-studio-text'
            }`}
          >
            <span className="text-base leading-none">{p.icon}</span>
            <span>{p.label}</span>
          </button>
        ))}
        {/* Export shortcut in nav bar */}
        <button
          onClick={() => setShowExport(true)}
          title="Export"
          className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[9px] text-studio-muted hover:text-studio-text transition-colors"
        >
          <span className="text-base leading-none">↗</span>
          <span>Export</span>
        </button>
      </nav>

      {/* ── Mobile panel drawer ────────────────────────────────────────
          Slides up from above the bottom nav; takes ~60 % of the screen */}
      {drawerOpen && (
        <>
          {/* Backdrop */}
          <div
            className="md:hidden fixed inset-0 z-30 bg-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          {/* Sheet */}
          <div className="md:hidden fixed inset-x-0 bottom-[calc(theme(spacing.14)_+_1px)] top-[35%] z-40 flex flex-col bg-studio-surface border-t-2 border-studio-accent rounded-t-2xl shadow-2xl">
            {/* Drag handle + title */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-studio-border shrink-0">
              <div className="flex items-center gap-2">
                <span>{activePanelMeta?.icon}</span>
                <span className="text-xs font-semibold text-studio-text">{activePanelMeta?.label}</span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-6 h-6 flex items-center justify-center rounded text-studio-muted hover:text-studio-text text-sm"
              >
                ✕
              </button>
            </div>
            {/* Render progress bar (mobile) */}
            {renderSession.isActive && (
              <div className="h-1 bg-studio-bg shrink-0">
                <div
                  className="h-full bg-studio-accent transition-all duration-300"
                  style={{ width: `${renderState.progress * 100}%` }}
                />
              </div>
            )}
            <div className="flex-1 overflow-y-auto">{renderPanel()}</div>
          </div>
        </>
      )}

      {/* Export overlay */}
      {showExport && <ExportPanel onClose={() => setShowExport(false)} />}
    </div>
  );
};

const TopToolbar: React.FC<{ onExport: () => void }> = ({ onExport }) => {
  const { engine, undo, redo, renderJobStatus, renderJobProgress } = useStudioStore();
  const { user } = useAuthStore();
  const router = useRouter();
  const [showUserMenu, setShowUserMenu] = useState(false);

  const isRendering = renderJobStatus === 'queued' || renderJobStatus === 'running';

  const handleLogout = () => {
    authClient.logout();
    router.push('/login');
  };

  return (
    <div className="h-10 flex items-center px-3 sm:px-4 border-b border-studio-border bg-studio-surface shrink-0 gap-2">
      {/* Brand */}
      <span className="text-sm font-bold text-studio-accent whitespace-nowrap">AI Video Studio</span>

      {/* Status text — hidden on very small screens */}
      <span className="hidden sm:block text-xs text-studio-muted">|</span>
      <span className="hidden sm:block text-xs text-studio-muted truncate">
        {renderJobStatus === 'completed'
          ? '✓ Render complete'
          : renderJobStatus === 'failed'
            ? '✗ Render failed'
            : isRendering
              ? `Rendering… ${Math.round(renderJobProgress * 100)}%`
              : 'Preview & Export'}
      </span>

      {/* Spacer */}
      <div className="ml-auto flex items-center gap-1">
        {/* Undo / Redo — hidden on mobile (space-constrained) */}
        <button
          onClick={undo}
          disabled={!engine?.canUndo}
          className="hidden sm:block px-2 py-1 text-xs rounded text-studio-muted hover:text-studio-text disabled:opacity-30 disabled:cursor-not-allowed"
          title="Undo (Ctrl+Z)"
        >
          ↩
        </button>
        <button
          onClick={redo}
          disabled={!engine?.canRedo}
          className="hidden sm:block px-2 py-1 text-xs rounded text-studio-muted hover:text-studio-text disabled:opacity-30 disabled:cursor-not-allowed"
          title="Redo (Ctrl+Y)"
        >
          ↪
        </button>
        <div className="hidden sm:block w-px h-4 bg-studio-border mx-1" />
        {/* Export button — hidden on mobile (Export is in the bottom nav) */}
        <button
          onClick={onExport}
          disabled={!engine?.composition}
          className="hidden md:flex px-3 py-1 text-xs font-medium rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed items-center gap-1.5"
          title="Export video"
        >
          {isRendering ? (
            <>
              <span className="animate-pulse">●</span>
              {Math.round(renderJobProgress * 100)}%
            </>
          ) : (
            <>↗ Export</>
          )}
        </button>
        {/* User menu */}
        <div className="hidden sm:block relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-7 h-7 rounded-full bg-studio-accent text-xs font-bold text-white flex items-center justify-center hover:opacity-80 transition-opacity"
            title={user?.email || 'User'}
          >
            {user?.email?.charAt(0).toUpperCase() || '?'}
          </button>
          {showUserMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
              <div className="absolute right-0 top-full mt-1 w-48 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50 py-1">
                <div className="px-3 py-2 border-b border-gray-800">
                  <p className="text-sm text-white truncate">{user?.email}</p>
                  <p className="text-xs text-gray-500 capitalize">{user?.role}</p>
                </div>
                <button
                  onClick={() => { router.push('/settings/profile'); setShowUserMenu(false); }}
                  className="w-full text-left px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 transition-colors"
                >
                  Settings
                </button>
                {user?.role === 'admin' && (
                  <button
                    onClick={() => { router.push('/admin'); setShowUserMenu(false); }}
                    className="w-full text-left px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 transition-colors"
                  >
                    Admin
                  </button>
                )}
                <div className="border-t border-gray-800 mt-1 pt-1">
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-gray-800 transition-colors"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
