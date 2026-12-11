export interface MarkerInput {
  id: string;
  anchorX: number;
  anchorY: number;
  badgeWidth?: number;
  badgeHeight?: number;
}

export interface MarkerLayoutResult {
  id: string;
  anchorX: number;
  anchorY: number;
  badgeX: number;
  badgeY: number;
  hasLeaderLine: boolean;
}

const DEFAULT_BADGE_WIDTH = 40;
const DEFAULT_BADGE_HEIGHT = 36;
const MIN_GAP = 8;
const EDGE_MARGIN = 10;
const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Resolves overlapping touchable marker buttons by gently pushing crowded buttons
 * into nearby spacious areas while keeping a leader line to the exact anatomical point.
 */
export function resolveMarkerLayout(
  markers: MarkerInput[],
  containerWidth: number,
  containerHeight: number,
): MarkerLayoutResult[] {
  if (markers.length === 0 || containerWidth <= 0 || containerHeight <= 0) {
    return [];
  }

  const nodes = markers.map((m, idx) => ({
    id: m.id,
    anchorX: m.anchorX,
    anchorY: m.anchorY,
    x: m.anchorX,
    y: m.anchorY,
    w: m.badgeWidth ?? DEFAULT_BADGE_WIDTH,
    h: m.badgeHeight ?? DEFAULT_BADGE_HEIGHT,
    idx,
  }));

  const iterations = Math.min(36, 12 + nodes.length * 2);

  for (let iter = 0; iter < iterations; iter += 1) {
    // 1. Repel overlapping or crowded badge boxes
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];

        const minDx = (a.w + b.w) / 2 + MIN_GAP;
        const minDy = (a.h + b.h) / 2 + MIN_GAP;

        let dx = b.x - a.x;
        let dy = b.y - a.y;

        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          const angle = (a.idx + b.idx + 1) * GOLDEN_ANGLE;
          dx = Math.cos(angle) * 2;
          dy = Math.sin(angle) * 2;
        }

        const overlapX = minDx - Math.abs(dx);
        const overlapY = minDy - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          const dist = Math.hypot(dx, dy) || 1;
          const push = Math.min(overlapX, overlapY) * 0.55;
          const ux = dx / dist;
          const uy = dy / dist;

          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }

    // 2. Mild attraction toward original anchor so labels don't drift unnecessarily far
    for (const node of nodes) {
      node.x += (node.anchorX - node.x) * 0.08;
      node.y += (node.anchorY - node.y) * 0.08;

      const minX = node.w / 2 + EDGE_MARGIN;
      const maxX = Math.max(minX, containerWidth - node.w / 2 - EDGE_MARGIN);
      const minY = node.h / 2 + EDGE_MARGIN;
      const maxY = Math.max(minY, containerHeight - node.h / 2 - EDGE_MARGIN);

      node.x = Math.min(maxX, Math.max(minX, node.x));
      node.y = Math.min(maxY, Math.max(minY, node.y));
    }
  }

  return nodes.map((n) => ({
    id: n.id,
    anchorX: n.anchorX,
    anchorY: n.anchorY,
    badgeX: n.x,
    badgeY: n.y,
    hasLeaderLine: Math.hypot(n.x - n.anchorX, n.y - n.anchorY) > 10,
  }));
}
