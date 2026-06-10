'use client';

import React from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { nodeToInspectorVM } from '@/adapters/inspector-adapter';

export const InspectorPanel: React.FC = () => {
  const { engine, selectedNodeIds, applyOperation } = useStudioStore();
  const composition = engine?.composition;
  const selectedNode = selectedNodeIds[0] && composition
    ? (composition.nodes as Record<string, unknown>)[selectedNodeIds[0]] as Record<string, unknown> ?? null
    : null;

  const vm = nodeToInspectorVM(selectedNode as import('shared').CompositionNode | null);

  if (!selectedNode || !vm.nodeId) {
    return <div className="p-4"><p className="text-xs text-studio-muted">Select a clip to inspect</p></div>;
  }

  const handleTextChange = (val: string) => {
    applyOperation({
      type: 'updateText',
      payload: { nodeId: vm.nodeId!, text: val },
    });
  };

  const handleColorChange = (val: string) => {
    const currentText = String(selectedNode.text ?? '');
    applyOperation({
      type: 'updateText',
      payload: { nodeId: vm.nodeId!, text: currentText, color: val },
    });
  };

  return (
    <div className="p-3 space-y-4">
      {vm.sections.map((section) => (
        <div key={section.title}>
          <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider mb-2">
            {section.title}
          </h3>
          <div className="space-y-1.5">
            {section.fields.map((field) => (
              <div key={field.key}>
                <span className="text-[10px] text-studio-muted block mb-0.5">{field.label}</span>
                {field.type === 'color' ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={field.value}
                      onChange={(e) => handleColorChange(e.target.value)}
                      className="w-6 h-6 rounded border border-studio-border cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-studio-muted">{field.value}</span>
                  </div>
                ) : field.key === 'text' ? (
                  <input
                    value={field.value}
                    onChange={(e) => handleTextChange(e.target.value)}
                    className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
                  />
                ) : (
                  <span className="text-[11px] text-studio-text font-mono block">{field.value}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
