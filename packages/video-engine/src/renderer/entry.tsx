import { registerRoot, Composition } from 'remotion';
import { CompositionFromScene } from './render-composition';

/**
 * Remotion entry point — registered statically at bundle time.
 *
 * The Composition's id is used by renderMedia() to select which
 * composition to render. The actual SceneComposition data is passed
 * via inputProps at render time.
 *
 * Duration/FPS/Resolution are defaults; renderMedia() can override
 * them when selecting the composition.
 */
const COMPOSITION_ID = 'StoryboardComposition';

const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id={COMPOSITION_ID}
      component={CompositionFromScene as React.FC<Record<string, unknown>>}
      durationInFrames={30}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};

registerRoot(RemotionRoot);
