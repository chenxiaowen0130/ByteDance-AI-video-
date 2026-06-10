import type { QueueAdapter } from './adapter';
import { InMemoryAdapter } from './inmemory-adapter';

let _adapter: QueueAdapter | null = null;

export function getQueueAdapter(): QueueAdapter {
  if (!_adapter) {
    _adapter = new InMemoryAdapter();
  }
  return _adapter;
}

export function setQueueAdapter(adapter: QueueAdapter): void {
  _adapter = adapter;
}
