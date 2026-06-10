import type { SceneComposition } from 'shared';

/**
 * View model for a timeline clip.
 */
export interface TimelineClipVM {
  id: string;
  trackIndex: number;
  type: string;
  label: string;
  startFrame: number;
  durationInFrames: number;
  color: string;
}

const TYPE_COLORS: Record<string, string> = {
  video: '#533483',
  image: '#3483A0',
  text: '#34A050',
  shape: '#A05034',
  audio: '#8383A0',
  group: '#505050',
};

/**
 * Adapts a SceneComposition into an array of TimelineClip view models.
 */
export function compositionToTimelineClips(composition: SceneComposition): TimelineClipVM[] {
  const clips: TimelineClipVM[] = [];
  let trackIndex = 0;

  for (const node of Object.values(composition.nodes)) {
    if (!node) continue;
    if (node.type === 'effect' || node.type === 'mask' || node.type === 'audio') continue;

    const n = node as Record<string, unknown>;
    const startFrame = (n.startFrame as number) ?? 0;
    const durationInFrames = (n.durationInFrames as number) ?? 90;

    clips.push({
      id: node.id,
      trackIndex: trackIndex++,
      type: node.type,
      label: node.type === 'text' ? String(n.text ?? '').slice(0, 20) : node.type,
      startFrame,
      durationInFrames,
      color: TYPE_COLORS[node.type] ?? '#505050',
    });
  }

  return clips;
}

/**
 * Returns the total number of frames a composition spans.
 */
export function compositionDuration(composition: SceneComposition): number {
  let maxEnd = 0;
  for (const node of Object.values(composition.nodes)) {
    if (!node) continue;
    const n = node as Record<string, unknown>;
    const start = (n.startFrame as number) ?? 0;
    const dur = (n.durationInFrames as number) ?? 0;
    const end = start + dur;
    if (end > maxEnd) maxEnd = end;
  }
  return Math.max(maxEnd, composition.durationInFrames);
}
