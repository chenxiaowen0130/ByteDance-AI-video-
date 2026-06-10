import type { CompositionNode } from 'shared';

/**
 * View model for the inspector panel fields.
 */
export interface InspectorField {
  key: string;
  label: string;
  type: 'text' | 'color' | 'number' | 'select';
  value: string;
}

/**
 * View model for the inspector.
 */
export interface InspectorVM {
  nodeId: string | null;
  nodeType: string | null;
  sections: InspectorSection[];
}

export interface InspectorSection {
  title: string;
  fields: InspectorField[];
}

/**
 * Adapts a CompositionNode into inspector view model.
 */
export function nodeToInspectorVM(node: CompositionNode | null): InspectorVM {
  if (!node) {
    return { nodeId: null, nodeType: null, sections: [] };
  }

  const n = node as Record<string, unknown>;
  const sections: InspectorSection[] = [];

  // Properties section
  const props: InspectorField[] = [
    { key: 'id', label: 'ID', type: 'text', value: String(node.id).slice(0, 12) + '...' },
    { key: 'type', label: 'Type', type: 'text', value: node.type },
    { key: 'zIndex', label: 'Layer', type: 'number', value: String(n.zIndex ?? 0) },
  ];
  sections.push({ title: 'Properties', fields: props });

  // Text section
  if (node.type === 'text') {
    sections.push({
      title: 'Text',
      fields: [
        { key: 'text', label: 'Content', type: 'text', value: String(n.text ?? '') },
        { key: 'fontSize', label: 'Font Size', type: 'number', value: String(n.fontSize ?? 24) },
        { key: 'fontWeight', label: 'Weight', type: 'text', value: String(n.fontWeight ?? 'normal') },
        { key: 'color', label: 'Color', type: 'color', value: String(n.color ?? '#FFFFFF') },
      ],
    });
  }

  // Transform section
  if (n.transform) {
    const t = n.transform as Record<string, unknown>;
    const pos = t.position as Record<string, unknown> | undefined;
    sections.push({
      title: 'Transform',
      fields: [
        { key: 'position.x', label: 'Pos X', type: 'number', value: String(pos?.x ?? 0) },
        { key: 'position.y', label: 'Pos Y', type: 'number', value: String(pos?.y ?? 0) },
        { key: 'opacity', label: 'Opacity', type: 'number', value: String(t.opacity ?? 1) },
      ],
    });
  }

  // Asset section
  if (n.assetUrl !== undefined) {
    sections.push({
      title: 'Asset',
      fields: [
        { key: 'assetUrl', label: 'URL', type: 'text', value: String(n.assetUrl ?? '').slice(0, 40) },
      ],
    });
  }

  return { nodeId: node.id, nodeType: node.type, sections };
}
