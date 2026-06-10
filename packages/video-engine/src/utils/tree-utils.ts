import type { CompositionNode, SceneComposition } from 'shared';

/**
 * Returns the root node of a composition. Throws if not found.
 */
export function getRootNode(composition: SceneComposition): CompositionNode {
  const root = composition.nodes[composition.rootNodeId];
  if (!root) {
    throw new Error(
      `Root node ${composition.rootNodeId} not found in composition ${composition.id}`,
    );
  }
  return root;
}

/**
 * Returns child nodes of a given node, preserving order.
 */
export function getChildNodes(
  nodes: Record<string, CompositionNode>,
  parent: CompositionNode,
): CompositionNode[] {
  return parent.childrenIds
    .map((id) => nodes[id])
    .filter((n): n is CompositionNode => n !== undefined);
}

/**
 * Returns visible child nodes (visibility !== 'hidden' && lockState !== 'systemLocked').
 */
export function getVisibleChildNodes(
  nodes: Record<string, CompositionNode>,
  parent: CompositionNode,
): CompositionNode[] {
  return getChildNodes(nodes, parent).filter(
    (n) => n.visibility !== 'hidden' && n.lockState !== 'systemLocked',
  );
}

/**
 * Collects all visible effect node children that are enabled.
 */
export function getEnabledEffects(
  nodes: Record<string, CompositionNode>,
  parentId: string,
): Array<CompositionNode & { type: 'effect'; effectConfig: { effectType: string } }> {
  const parent = nodes[parentId];
  if (!parent) return [];
  return parent.childrenIds
    .map((id) => nodes[id])
    .filter(
      (n): n is CompositionNode & { type: 'effect'; effectConfig: { effectType: string } } =>
        n !== undefined &&
        n.type === 'effect' &&
        'enabled' in n &&
        (n as { enabled: boolean }).enabled === true,
    );
}

/**
 * Walks the subtree to find a node by its ID.
 */
export function findNodeById(
  nodes: Record<string, CompositionNode>,
  nodeId: string,
): CompositionNode | undefined {
  return nodes[nodeId];
}

/**
 * Validates that the composition has all required fields before rendering.
 * Returns array of error messages (empty = valid).
 */
export function validateCompositionForRender(
  composition: SceneComposition,
): string[] {
  const errors: string[] = [];

  if (!composition.id) errors.push('composition.id is missing');
  if (!composition.rootNodeId) errors.push('composition.rootNodeId is missing');
  if (!composition.nodes || Object.keys(composition.nodes).length === 0) {
    errors.push('composition.nodes is empty');
  }
  if (!composition.bounds) errors.push('composition.bounds is missing');
  if (!composition.durationInFrames || composition.durationInFrames < 1) {
    errors.push('composition.durationInFrames must be >= 1');
  }

  const root = composition.nodes[composition.rootNodeId];
  if (!root) {
    errors.push(`rootNodeId "${composition.rootNodeId}" not found in nodes`);
  } else if (root.parentId !== null) {
    errors.push(`root node "${root.id}" must have parentId === null`);
  }

  return errors;
}
