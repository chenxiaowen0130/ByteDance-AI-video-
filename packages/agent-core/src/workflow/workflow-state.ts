import type { WorkflowStatus } from '../types/workflow-types';
import type { NodeResult } from './workflow-node';

/**
 * Mutable state of a workflow execution.
 * Tracks which nodes have completed, failed, or are currently running.
 */
export class WorkflowState {
  readonly workflowId: string;
  status: WorkflowStatus = 'pending';
  currentNodeId: string | null = null;
  completedNodes: string[] = [];
  failedNodes: string[] = [];
  skippedNodes: string[] = [];
  nodeResults = new Map<string, NodeResult>();
  retryCounts = new Map<string, number>();
  startTime: number;
  endTime: number | null = null;
  error: Error | null = null;

  constructor(workflowId: string) {
    this.workflowId = workflowId;
    this.startTime = Date.now();
  }

  markRunning(nodeId: string): void {
    this.status = 'running';
    this.currentNodeId = nodeId;
  }

  markCompleted(nodeId: string, result: NodeResult): void {
    this.completedNodes.push(nodeId);
    this.nodeResults.set(nodeId, result);
    if (this.completedNodes.length + this.failedNodes.length + this.skippedNodes.length === 0) {
      // All nodes done
    }
  }

  markFailed(nodeId: string, result: NodeResult): void {
    this.failedNodes.push(nodeId);
    this.nodeResults.set(nodeId, result);
  }

  markSkipped(nodeId: string, result: NodeResult): void {
    this.skippedNodes.push(nodeId);
    this.nodeResults.set(nodeId, result);
  }

  incrementRetry(nodeId: string): number {
    const count = (this.retryCounts.get(nodeId) ?? 0) + 1;
    this.retryCounts.set(nodeId, count);
    return count;
  }

  getRetryCount(nodeId: string): number {
    return this.retryCounts.get(nodeId) ?? 0;
  }

  complete(): void {
    this.status = 'completed';
    this.endTime = Date.now();
    this.currentNodeId = null;
  }

  fail(error: Error): void {
    this.status = 'failed';
    this.endTime = Date.now();
    this.error = error;
    this.currentNodeId = null;
  }

  duration(): number {
    const end = this.endTime ?? Date.now();
    return end - this.startTime;
  }
}
