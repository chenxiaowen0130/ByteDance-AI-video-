/** DevTools Runtime — orchestration graph, event timeline, GPU viewer, CRDT debugger. */
export class DevToolsRuntime {
  private observers: Map<string, Array<(data: unknown) => void>> = new Map();
  observe(topic: string, fn: (data: unknown) => void): () => void { if (!this.observers.has(topic)) this.observers.set(topic, []); this.observers.get(topic)!.push(fn); return () => { const arr = this.observers.get(topic); if (arr) { const idx = arr.indexOf(fn); if (idx >= 0) arr.splice(idx, 1); } }; }
  emit(topic: string, data: unknown): void { for (const fn of this.observers.get(topic) ?? []) fn(data); }
}
