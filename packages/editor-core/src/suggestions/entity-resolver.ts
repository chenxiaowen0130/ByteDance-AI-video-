/**
 * Entity Resolver — resolves natural language target descriptions
 * to actual node IDs within a SceneComposition.
 *
 * Works with the EditIntent parser to figure out "which node"
 * the user is referring to when they say "the text" or "this".
 */

import type { CompositionNode, SceneComposition, NodeId } from 'shared';
import type { TargetDescriptor } from './edit-intent';

export interface ResolvedTarget {
  nodeIds: string[];
  /** How the target was resolved */
  resolutionMethod: 'selected' | 'typeMatch' | 'textMatch' | 'labelMatch' | 'positionMatch' | 'idMatch' | 'fallback';
}

/**
 * Resolve a target descriptor to actual node IDs using the
 * current composition state and selection context.
 */
export function resolveTarget(
  target: TargetDescriptor,
  composition: SceneComposition,
  selectedNodeIds: string[],
): ResolvedTarget {
  const allNodes = Object.values(composition.nodes) as CompositionNode[];

  switch (target.kind) {
    case 'selected': {
      if (selectedNodeIds.length > 0) {
        return { nodeIds: selectedNodeIds, resolutionMethod: 'selected' };
      }
      // Fallback: use the root node
      return { nodeIds: [composition.rootNodeId], resolutionMethod: 'fallback' };
    }

    case 'byId': {
      if (composition.nodes[target.nodeId as NodeId]) {
        return { nodeIds: [target.nodeId], resolutionMethod: 'idMatch' };
      }
      return { nodeIds: [], resolutionMethod: 'fallback' };
    }

    case 'byType': {
      const matches = allNodes.filter((n) => n.type === target.nodeType);
      if (matches.length === 0) {
        // Fall back to selected or root
        return resolveTarget({ kind: 'selected', nodeIds: selectedNodeIds }, composition, selectedNodeIds);
      }
      // If there's a single match, return it. Multiple matches → return all visible
      const visible = matches.filter((n) => n.visibility !== 'hidden');
      return {
        nodeIds: (visible.length > 0 ? visible : matches).map((n) => n.id),
        resolutionMethod: 'typeMatch',
      };
    }

    case 'byText': {
      const matches = allNodes.filter(
        (n) => n.type === 'text' && n.text.toLowerCase().includes(target.contains.toLowerCase()),
      );
      return {
        nodeIds: matches.map((n) => n.id),
        resolutionMethod: 'textMatch',
      };
    }

    case 'byLabel': {
      const matches = allNodes.filter(
        (n) => 'label' in n && (n as Record<string, unknown>).label === target.label,
      );
      return {
        nodeIds: matches.map((n) => n.id),
        resolutionMethod: 'labelMatch',
      };
    }

    case 'byPosition': {
      // Heuristic: find nodes near the specified edge
      const positioned = allNodes
        .filter((n) => 'transform' in n)
        .map((n) => {
          const t = (n as Record<string, unknown>).transform as Record<string, number> | undefined;
          return { id: n.id, x: t?.x ?? 0, y: t?.y ?? 0 };
        });

      if (positioned.length === 0) return { nodeIds: [], resolutionMethod: 'positionMatch' };

      switch (target.position) {
        case 'top':
          positioned.sort((a, b) => a.y - b.y);
          return { nodeIds: [positioned[0]!.id], resolutionMethod: 'positionMatch' };
        case 'bottom':
          positioned.sort((a, b) => b.y - a.y);
          return { nodeIds: [positioned[0]!.id], resolutionMethod: 'positionMatch' };
        case 'left':
          positioned.sort((a, b) => a.x - b.x);
          return { nodeIds: [positioned[0]!.id], resolutionMethod: 'positionMatch' };
        case 'right':
          positioned.sort((a, b) => b.x - a.x);
          return { nodeIds: [positioned[0]!.id], resolutionMethod: 'positionMatch' };
        case 'center':
          positioned.sort((a, b) => {
            const distA = Math.abs(a.x) + Math.abs(a.y);
            const distB = Math.abs(b.x) + Math.abs(b.y);
            return distA - distB;
          });
          return { nodeIds: [positioned[0]!.id], resolutionMethod: 'positionMatch' };
      }
    }
  }
}
