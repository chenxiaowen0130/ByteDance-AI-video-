import type { EditOperation } from '../types/operation-types';

export interface ValidationError {
  operation: EditOperation;
  code: string;
  message: string;
}

/**
 * Validates an edit operation before applying it.
 * Returns an array of errors (empty = valid).
 */
export function validateOperation(operation: EditOperation): ValidationError[] {
  const errors: ValidationError[] = [];

  switch (operation.type) {
    case 'moveNode': {
      const { nodeId, newParentId } = operation.payload;
      if (!nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      if (nodeId === newParentId) {
        errors.push({ operation, code: 'self-parent', message: 'node cannot be its own parent' });
      }
      break;
    }

    case 'trimClip': {
      const { nodeId, newDuration } = operation.payload;
      if (!nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      if (newDuration <= 0) {
        errors.push({ operation, code: 'invalid-duration', message: 'duration must be positive' });
      }
      break;
    }

    case 'splitClip': {
      const { nodeId, splitFrame } = operation.payload;
      if (!nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      if (splitFrame < 0) {
        errors.push({ operation, code: 'invalid-split-frame', message: 'splitFrame must be >= 0' });
      }
      break;
    }

    case 'deleteNode': {
      if (!operation.payload.nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      break;
    }

    case 'duplicateNode': {
      if (!operation.payload.nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      break;
    }

    case 'replaceAsset': {
      const { nodeId, assetUrl } = operation.payload;
      if (!nodeId) errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      if (!assetUrl) errors.push({ operation, code: 'missing-asset-url', message: 'assetUrl is required' });
      break;
    }

    case 'updateText': {
      const { nodeId, text } = operation.payload;
      if (!nodeId) errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      if (text !== undefined && text.length === 0) {
        errors.push({ operation, code: 'empty-text', message: 'text cannot be empty' });
      }
      break;
    }

    case 'updateEffect': {
      if (!operation.payload.effectNodeId) {
        errors.push({ operation, code: 'missing-effect-node-id', message: 'effectNodeId is required' });
      }
      break;
    }

    case 'reorderLayer': {
      if (!operation.payload.nodeId) {
        errors.push({ operation, code: 'missing-node-id', message: 'nodeId is required' });
      }
      break;
    }

    case 'addNode': {
      if (!operation.payload.node) {
        errors.push({ operation, code: 'missing-node', message: 'node is required' });
      }
      if (!operation.payload.node.id) {
        errors.push({ operation, code: 'missing-node-id', message: 'node.id is required' });
      }
      break;
    }
  }

  return errors;
}

/**
 * Validates an array of operations. Returns all errors found.
 */
export function validateOperations(operations: EditOperation[]): ValidationError[] {
  return operations.flatMap(validateOperation);
}
