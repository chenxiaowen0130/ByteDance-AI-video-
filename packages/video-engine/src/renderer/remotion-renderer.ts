import { bundle } from '@remotion/bundler';
import { getCompositions, renderMedia, type RenderMediaOptions } from '@remotion/renderer';
import path from 'path';
import fs from 'fs';
import type { SceneComposition } from 'shared';
import { validateCompositionForRender } from '../utils/tree-utils';
import { verifyAndRefreshCache } from '../cache/fingerprint-cache';

/**
 * Renders a SceneComposition to a video file using Remotion's renderMedia().
 *
 * Pipeline:
 *  1. Validate composition
 *  2. Check fingerprint cache — skip render if unchanged and output exists
 *  3. Bundle the React entry point via @remotion/bundler
 *  4. Select the composition matching the scene
 *  5. Call renderMedia() to produce MP4 output
 *  6. Return the output path
 */
export async function renderCompositionToVideo(
  composition: SceneComposition,
  outputPath: string,
  onProgress?: (frame: number, totalFrames: number) => void,
): Promise<string> {
  // Step 1: Validate
  const errors = validateCompositionForRender(composition);
  if (errors.length > 0) {
    throw new Error(`Composition validation failed:\n${errors.join('\n')}`);
  }

  // Step 2: Check fingerprint cache — skip render if unchanged
  const cacheValid = verifyAndRefreshCache(composition);
  if (cacheValid && fs.existsSync(outputPath)) {
    const stats = fs.statSync(outputPath);
    if (stats.size > 0) {
      console.log('[Render] Cache hit — skipping redundant render for', outputPath);
      return outputPath;
    }
  }
  if (!cacheValid) {
    console.log('[Render] Fingerprint changed — re-rendering');
  }

  // Step 3: Bundle the entry point
  const entryPoint = path.join(__dirname, '..', '..', 'src', 'renderer', 'entry.tsx');
  const entryPointDist = path.join(__dirname, 'entry.tsx');

  let serveUrl: string;
  try {
    if (fs.existsSync(entryPoint)) {
      serveUrl = await bundle({ entryPoint });
    } else if (fs.existsSync(entryPointDist)) {
      serveUrl = await bundle({ entryPoint: entryPointDist });
    } else {
      throw new Error(
        `Entry point not found at ${entryPoint} or ${entryPointDist}`,
      );
    }
  } catch (err) {
    throw new Error(
      `Failed to bundle Remotion entry point: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // Step 4: Get registered compositions
  let comps: Awaited<ReturnType<typeof getCompositions>>;
  try {
    comps = await getCompositions(serveUrl);
  } catch (err) {
    throw new Error(
      `Failed to get compositions from bundle: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const matchingComp = comps.find((c) => c.id === 'StoryboardComposition');
  if (!matchingComp) {
    throw new Error(
      `Composition "StoryboardComposition" not found in bundle. Available: ${comps.map((c) => c.id).join(', ')}`,
    );
  }

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Step 5: Render
  const renderOptions: Partial<RenderMediaOptions> = {
    composition: matchingComp,
    serveUrl,
    codec: 'h264',
    outputLocation: outputPath,
    inputProps: { composition },
  };

  try {
    await renderMedia({
      ...renderOptions,
      onProgress: onProgress
        ? ({ renderedFrames, renderedDoneIn }) => {
            onProgress(renderedFrames, renderedDoneIn ?? 0);
          }
        : undefined,
    } as RenderMediaOptions);
  } catch (err) {
    throw new Error(
      `remotion renderMedia failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  console.log(`[Render] Output written to ${outputPath}`);

  return outputPath;
}
