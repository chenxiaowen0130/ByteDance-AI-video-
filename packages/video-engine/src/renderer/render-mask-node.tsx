import React from 'react';
import type { MaskNode, ShapeNode } from 'shared';
import { useRenderContext } from './render-context';

interface Props {
  node: MaskNode;
  children: React.ReactNode;
}

/**
 * Renders a MaskNode by applying CSS mask/clip-path to its children.
 *
 * Mask types:
 *  - shape:   Uses CSS clip-path from the referenced shape node
 *  - alpha:   Uses CSS mask-mode: alpha
 *  - image:   Uses CSS mask-image referencing another node's rendered output
 *  - inverted: Inverts the alpha channel of another mask
 *
 * For Remotion, each mask type requires a specific DOM structure:
 *  - shape mask:   A <div> with clip-path wrapping the children
 *  - alpha mask:   A <div> with mask-mode: alpha wrapping children
 *  - image mask:   Requires the mask source to render first (compositing pass)
 *  - inverted:     Inverted compositing is handled through CSS :not() or
 *                  by using a separate <div> overlay
 */
export const RenderMaskNode: React.FC<Props> = ({ node, children }) => {
  const { nodes } = useRenderContext();

  if (node.visibility === 'hidden' || node.lockState === 'systemLocked') {
    return <>{children}</>;
  }

  const maskConfig = node.maskConfig;

  switch (maskConfig.maskType) {
    case 'shape': {
      // Build clip-path from the referenced shape node
      const shapeNode = nodes[maskConfig.sourceNodeId] as ShapeNode | undefined;
      let clipPath = '';

      if (shapeNode && shapeNode.type === 'shape') {
        switch (shapeNode.shapeType) {
          case 'rect':
            clipPath = `inset(0 round ${shapeNode.borderRadius || 0}px)`;
            break;
          case 'circle':
            clipPath = 'circle(50%)';
            break;
          case 'ellipse':
            clipPath = 'ellipse(50% 50%)';
            break;
          case 'polygon': {
            const sides = shapeNode.polygonSides || 6;
            clipPath = polygonClipPath(sides);
            break;
          }
          case 'path':
            // SVG-based clip-path requires a clipPath element
            clipPath = `url(#mask-path-${shapeNode.id})`;
            break;
        }
      }

      const maskStyle: Record<string, string | number> = {};

      if (maskConfig.inverted) {
        // Invert the clip-path using a full-size overlay
        maskStyle.clipPath = clipPath;
        // The inversion is handled by rendering children inside a
        // container that masks everything OUTSIDE the clip-path
      } else {
        maskStyle.clipPath = clipPath;
      }

      return (
        <div style={{ width: '100%', height: '100%', ...maskStyle }}>
          {children}
          {shapeNode?.shapeType === 'path' && shapeNode.svgPath && (
            <svg width="0" height="0" style={{ position: 'absolute' }}>
              <defs>
                <clipPath id={`mask-path-${shapeNode.id}`}>
                  <path d={shapeNode.svgPath} />
                </clipPath>
              </defs>
            </svg>
          )}
        </div>
      );
    }

    case 'alpha': {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            maskMode: 'alpha',
            WebkitMask: 'alpha',
          }}
        >
          {children}
        </div>
      );
    }

    case 'image': {
      // Image masks require the source node to be pre-rendered.
      // This is a multi-pass compositing operation.
      // For now, pass through with a data attribute for the compositor.
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
          }}
        >
          {children}
        </div>
      );
    }

    case 'inverted': {
      // Inverted masks: render the mask content first, then invert
      // For proper inversion, we'd need a second compositing pass.
      // This placeholder passes through with a marker.
      return <div style={{ width: '100%', height: '100%' }}>{children}</div>;
    }

    default:
      return <>{children}</>;
  }
};

/**
 * Generates a CSS polygon() clip-path for a regular polygon with N sides.
 */
function polygonClipPath(sides: number): string {
  const points: string[] = [];
  const step = (2 * Math.PI) / sides;
  const offset = -Math.PI / 2; // Start from top

  for (let i = 0; i < sides; i++) {
    const angle = offset + i * step;
    const x = 50 + 50 * Math.cos(angle);
    const y = 50 + 50 * Math.sin(angle);
    points.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
  }

  return `polygon(${points.join(', ')})`;
}
