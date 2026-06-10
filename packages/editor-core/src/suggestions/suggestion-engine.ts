/**
 * Edit Suggestion Engine — the main entry point for AI-powered editing.
 *
 * Takes a natural language command + current composition state and
 * produces a list of suggested EditOperations that can be applied
 * directly or shown to the user for confirmation.
 *
 * Design:
 *  1. Parse the NL command into structured EditIntents
 *  2. Resolve targets to actual node IDs
 *  3. Generate EditOperations from resolved intents
 *  4. Rank suggestions by confidence and impact
 */

import type { SceneComposition, NodeId } from 'shared';
import type { EditOperation } from '../types/operation-types';
import { parseEditCommand, type ParsedEditIntent } from './edit-intent';
import { resolveTarget, type ResolvedTarget } from './entity-resolver';

export interface EditSuggestion {
  /** The operation to apply */
  operation: EditOperation;
  /** Human-readable explanation of what this will do */
  explanation: string;
  /** Parsed intent that generated this suggestion */
  intent: ParsedEditIntent;
  /** Resolved target nodes */
  target: ResolvedTarget;
  /** Overall confidence (0-1) */
  confidence: number;
}

export interface SuggestionResult {
  suggestions: EditSuggestion[];
  /** The top-ranked suggestion */
  top: EditSuggestion | null;
  /** If true, the top suggestion is high-confidence and can be auto-applied */
  canAutoApply: boolean;
}

/**
 * Generate edit suggestions from a natural language command.
 */
export function generateSuggestions(
  command: string,
  composition: SceneComposition,
  selectedNodeIds: string[] = [],
): SuggestionResult {
  const intents = parseEditCommand(command, composition);

  if (intents.length === 0) {
    return { suggestions: [], top: null, canAutoApply: false };
  }

  const suggestions: EditSuggestion[] = [];

  for (const intent of intents) {
    const target = resolveTarget(intent.target, composition, selectedNodeIds);

    if (target.nodeIds.length === 0) continue;

    for (const nodeId of target.nodeIds) {
      const operation = intentToOperation(intent, nodeId, composition);
      if (!operation) continue;

      const explanation = generateExplanation(intent, target, nodeId, composition);

      suggestions.push({
        operation,
        explanation,
        intent,
        target,
        confidence: intent.confidence * (target.resolutionMethod === 'fallback' ? 0.5 : 1.0),
      });
    }
  }

  suggestions.sort((a, b) => b.confidence - a.confidence);

  return {
    suggestions,
    top: suggestions[0] ?? null,
    canAutoApply: suggestions.length > 0 && suggestions[0]!.confidence > 0.85,
  };
}

/**
 * Convert a parsed intent + resolved node ID into a concrete EditOperation.
 */
function intentToOperation(
  intent: ParsedEditIntent,
  nodeId: string,
  composition: SceneComposition,
): EditOperation | null {
  const node = composition.nodes[nodeId as NodeId];
  if (!node) return null;

  switch (intent.action) {
    case 'move': {
      return {
        type: 'moveNode',
        payload: {
          nodeId,
          newParentId: node.parentId,
          newIndex: 0,
          newStartFrame: ('startFrame' in node ? (node as Record<string, unknown>).startFrame as number : 0),
        },
      };
    }

    case 'resize': {
      const scale = intent.params.scale as number;
      return {
        type: 'updateEffect',
        payload: {
          effectNodeId: nodeId,
          effectConfig: { type: 'scale', scaleX: scale, scaleY: scale },
        },
      };
    }

    case 'changeText': {
      const text = intent.params.text as string;
      if (node.type !== 'text') return null;
      return {
        type: 'updateText',
        payload: { nodeId, text },
      };
    }

    case 'changeFont': {
      const fontFamily = intent.params.fontFamily as string;
      if (node.type !== 'text') return null;
      return {
        type: 'updateText',
        payload: { nodeId, text: node.text, fontFamily },
      };
    }

    case 'changeColor': {
      const color = intent.params.color as string;
      if (node.type !== 'text') return null;
      return {
        type: 'updateText',
        payload: { nodeId, text: node.text, color },
      };
    }

    case 'changeSpeed': {
      const speed = intent.params.speed as number;
      if (node.type !== 'video') return null;
      return {
        type: 'trimClip',
        payload: {
          nodeId,
          newStartFrame: ('startFrame' in node ? (node as Record<string, unknown>).startFrame as number : 0),
          newDuration: Math.round(
            ('durationInFrames' in node ? (node as Record<string, unknown>).durationInFrames as number : 30) / speed,
          ),
        },
      };
    }

    case 'delete': {
      return {
        type: 'deleteNode',
        payload: { nodeId },
      };
    }

    case 'duplicate': {
      return {
        type: 'duplicateNode',
        payload: { nodeId },
      };
    }

    case 'reorder': {
      const direction = intent.params.direction as string;
      const newZIndex = direction === 'front' || direction === 'forward' ? 100 : -1;
      return {
        type: 'reorderLayer',
        payload: { nodeId, newZIndex },
      };
    }

    case 'addEffect': {
      const effectType = intent.params.effectType as string;
      return {
        type: 'updateEffect',
        payload: {
          effectNodeId: nodeId,
          effectConfig: { type: effectType, enabled: true },
        },
      };
    }

    default:
      return null;
  }
}

function generateExplanation(
  intent: ParsedEditIntent,
  _target: ResolvedTarget,
  nodeId: string,
  composition: SceneComposition,
): string {
  const node = composition.nodes[nodeId as NodeId];
  const nodeDesc = node ? `${node.type} "${nodeId.slice(0, 8)}..."` : nodeId;

  const actionMap: Record<string, string> = {
    move: `Move ${nodeDesc} to ${intent.params.direction}`,
    resize: `Resize ${nodeDesc} by ${Math.round((intent.params.scale as number) * 100)}%`,
    changeText: `Change text of ${nodeDesc} to "${intent.params.text}"`,
    changeFont: `Change font of ${nodeDesc} to ${intent.params.fontFamily}`,
    changeColor: `Change color of ${nodeDesc} to ${intent.params.color}`,
    changeOpacity: `Set opacity of ${nodeDesc} to ${Math.round((intent.params.opacity as number) * 100)}%`,
    changeSpeed: `Change playback speed of ${nodeDesc} to ${intent.params.speed}x`,
    delete: `Delete ${nodeDesc}`,
    duplicate: `Duplicate ${nodeDesc}`,
    addEffect: `Add ${intent.params.effectType} effect to ${nodeDesc}`,
    removeEffect: `Remove effect from ${nodeDesc}`,
    reorder: `Bring ${nodeDesc} to ${intent.params.direction}`,
    align: `Align ${nodeDesc} to ${intent.params.alignment}`,
  };

  return actionMap[intent.action] ?? `${intent.action} on ${nodeDesc}`;
}
