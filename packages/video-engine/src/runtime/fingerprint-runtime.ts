import type { SceneComposition, CompositionNode } from 'shared';

/**
 * Simple deterministic string hash (FNV-1a style, 32-bit, base-36 encoded).
 * Always produces the same output for the same input.
 */
function deterministicHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + code;
    hash |= 0;
  }
  return Math.abs(hash).toString(36).padStart(8, '0');
}

/**
 * Computes the render fingerprint for a single node.
 * The fingerprint includes all properties that affect the visual output.
 * Two nodes with identical fingerprint will render identically.
 */
export function nodeFingerprint(
  node: CompositionNode,
  nodes: Record<string, CompositionNode>,
): string {
  const parts: string[] = [node.type, node.visibility, node.lockState];

  // Type-specific visual properties
  switch (node.type) {
    case 'video':
      parts.push(
        node.assetUrl,
        String(node.trimStart),
        String(node.trimDuration),
        String(node.playbackSpeed),
      );
      break;
    case 'image':
      parts.push(node.assetUrl, node.fit);
      break;
    case 'text':
      parts.push(
        node.text,
        node.fontFamily,
        String(node.fontSize),
        node.fontWeight,
        node.color,
        String(node.letterSpacing),
      );
      break;
    case 'shape':
      parts.push(
        node.fill ?? 'none',
        node.stroke ?? 'none',
        String(node.strokeWidth),
        node.shapeType,
      );
      break;
    case 'audio':
      parts.push(node.assetUrl, String(node.trimStart), String(node.trimDuration));
      break;
    case 'effect':
      parts.push(JSON.stringify(node.effectConfig), String(node.enabled));
      break;
    case 'mask':
      parts.push(JSON.stringify(node.maskConfig));
      break;
    case 'group':
      parts.push(node.label);
      break;
    default:
      break;
  }

  // Include children fingerprints
  for (const childId of node.childrenIds) {
    const child = nodes[childId];
    if (child) {
      parts.push(nodeFingerprint(child, nodes));
    }
  }

  return deterministicHash(parts.join('|'));
}

/**
 * Computes the full graph fingerprint for a composition.
 * Sorts node fingerprints by ID for determinism.
 */
export function graphFingerprint(
  composition: SceneComposition,
): string {
  const nodeHashes: string[] = [];
  for (const [, node] of Object.entries(composition.nodes)) {
    if (!node) continue;
    nodeHashes.push(`${node.id}:${nodeFingerprint(node, composition.nodes as Record<string, CompositionNode>)}`);
  }
  nodeHashes.sort();
  return deterministicHash(nodeHashes.join('|'));
}

/**
 * Verifies that a composition's stored fingerprint matches the computed one.
 * Returns true if the composition is unchanged.
 */
export function verifyFingerprint(composition: SceneComposition): boolean {
  const current = composition.fingerprint.graphHash;
  const computed = graphFingerprint(composition);
  return current === computed;
}
