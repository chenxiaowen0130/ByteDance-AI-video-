'use client';

import { useEffect, useCallback, useState } from 'react';

interface CommandItem {
  id: string;
  label: string;
  shortcut?: string;
  icon?: string;
  action: () => void;
  category?: string;
}

interface CommandPaletteProps {
  items: CommandItem[];
  /** When true, shows as an overlay modal */
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ items, open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const filtered = items.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.category?.toLowerCase().includes(query.toLowerCase()),
  );

  const reset = useCallback(() => {
    setQuery('');
    setSelectedIdx(0);
  }, []);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        reset();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].action();
        onClose();
        reset();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIdx, onClose, reset]);

  // Global ⌘K / Ctrl+K toggle
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (open) {
          onClose();
          reset();
        } else {
          // Open — caller should manage this via open prop
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, reset]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-xl bg-studio-surface border border-studio-border shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-studio-border">
          <span className="text-studio-muted text-sm">⌘</span>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0); }}
            placeholder="Type a command..."
            className="flex-1 bg-transparent text-sm text-studio-fg outline-none placeholder:text-studio-muted"
          />
          <kbd className="text-xs text-studio-muted bg-studio-border/30 px-2 py-0.5 rounded">esc</kbd>
        </div>
        <div className="max-h-64 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <p className="text-studio-muted text-sm text-center py-6">No results</p>
          )}
          {filtered.map((item, i) => (
            <button
              key={item.id}
              onClick={() => { item.action(); onClose(); reset(); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                i === selectedIdx ? 'bg-studio-accent text-white' : 'hover:bg-studio-border/30 text-studio-fg'
              }`}
            >
              <span className="text-base w-6 text-center">{item.icon ?? '>'}</span>
              <span className="flex-1">{item.label}</span>
              {item.shortcut && (
                <kbd className="text-xs text-studio-muted bg-studio-border/50 px-1.5 py-0.5 rounded">
                  {item.shortcut}
                </kbd>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Pre-built set of studio commands */
export function useStudioCommands(): CommandItem[] {
  return [
    { id: 'generate-script', label: 'Generate Script', shortcut: '⌘G', icon: '✏', category: 'Script', action: () => {} },
    { id: 'upload-asset', label: 'Upload Asset', shortcut: '⌘U', icon: '📁', category: 'Asset', action: () => {} },
    { id: 'start-render', label: 'Start Render', shortcut: '⌘R', icon: '🎬', category: 'Render', action: () => {} },
    { id: 'check-compliance', label: 'Check Compliance', icon: '🛡', category: 'Review', action: () => {} },
    { id: 'analyze-viral', label: 'Analyze Viral Patterns', icon: '🔥', category: 'Viral', action: () => {} },
    { id: 'toggle-panel-script', label: 'Show Script Panel', icon: '📝', category: 'Panel', action: () => {} },
    { id: 'toggle-panel-assets', label: 'Show Asset Panel', icon: '🖼', category: 'Panel', action: () => {} },
    { id: 'toggle-panel-timeline', label: 'Show Timeline', icon: '⏱', category: 'Panel', action: () => {} },
    { id: 'undo', label: 'Undo', shortcut: '⌘Z', icon: '↩', category: 'Edit', action: () => {} },
    { id: 'redo', label: 'Redo', shortcut: '⇧⌘Z', icon: '↪', category: 'Edit', action: () => {} },
  ];
}
