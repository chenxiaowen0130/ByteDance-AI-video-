import React from 'react';
import { Audio } from 'remotion';
import type { AudioNode } from 'shared';

interface Props {
  node: AudioNode;
}

/**
 * Renders an AudioNode as a Remotion <Audio> element.
 * Audio nodes are invisible in the viewport but contribute to the audio mix.
 */
export const RenderAudioNode: React.FC<Props> = ({ node }) => {

  if (node.visibility === 'hidden' || node.lockState === 'systemLocked') {
    return null;
  }

  return (
    <Audio
      src={node.assetUrl}
      startFrom={node.trimStart}
      endAt={node.trimStart + node.trimDuration}
      volume={node.volume}
      playbackRate={node.playbackSpeed}
    />
  );
};
