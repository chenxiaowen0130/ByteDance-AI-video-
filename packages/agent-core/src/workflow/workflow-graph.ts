import type { WorkflowNode } from './workflow-node';
import type { WorkflowEdge } from './workflow-edge';

/**
 * A directed acyclic graph (DAG) of workflow nodes.
 * Designed specifically for media/AI video workflows — not a general-purpose DAG.
 *
 * The graph defines the execution order:
 *   Script → Storyboard → Composition → RenderPlan → RenderExecute
 *
 * With support for:
 *  - conditional branching
 *  - parallel node execution
 *  - retry edges
 */
export interface WorkflowGraph {
  /** Unique workflow definition id. */
  readonly id: string;
  /** Human-readable name for the workflow. */
  readonly name: string;
  /** Description of what this workflow generates. */
  readonly description: string;
  /** All nodes in the graph. */
  readonly nodes: WorkflowNode[];
  /** All edges connecting nodes. */
  readonly edges: WorkflowEdge[];
  /** The entry point node id. */
  readonly entryPointId: string;
}

/**
 * Builds a topological ordering of nodes.
 * Returns node ids in execution order.
 * Throws if the graph contains a cycle.
 */
export function topologicalSort(graph: WorkflowGraph): string[] {
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const order: string[] = [];
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  function visit(nodeId: string): void {
    if (visited.has(nodeId)) return;
    if (visiting.has(nodeId)) {
      throw new Error(`Cycle detected in workflow graph at node "${nodeId}"`);
    }
    visiting.add(nodeId);

    const node = nodeMap.get(nodeId);
    if (!node) {
      throw new Error(`Node "${nodeId}" not found in graph`);
    }

    // Visit all predecessors first (nodes that feed into this node)
    const predecessors = graph.edges
      .filter((e) => e.to === nodeId)
      .map((e) => e.from);

    for (const predId of predecessors) {
      if (!visited.has(predId)) {
        visit(predId);
      }
    }

    visiting.delete(nodeId);
    visited.add(nodeId);
    order.push(nodeId);
  }

  visit(graph.entryPointId);

  return order;
}

/**
 * Returns dependency node ids for a given node (incoming edges).
 */
export function getDependencies(graph: WorkflowGraph, nodeId: string): string[] {
  return graph.edges
    .filter((e) => e.to === nodeId)
    .map((e) => e.from);
}

/**
 * Returns dependent node ids for a given node (outgoing edges).
 */
export function getDependents(graph: WorkflowGraph, nodeId: string): Array<{
  nodeId: string;
  edge: WorkflowEdge;
}> {
  return graph.edges
    .filter((e) => e.from === nodeId)
    .map((e) => ({ nodeId: e.to, edge: e }));
}
