import { describe, expect, it } from 'vitest';
import {
  containerPointToNormalized,
  getContainedImageBox,
  getShorterSideNormalizedDistance,
  getToleranceRadiusPx,
  normalizedToContainerPoint,
} from './coordinates';

describe('coordinates utilities', () => {
  it('computes object-fit: contain box for landscape image in portrait container', () => {
    const box = getContainedImageBox({ width: 400, height: 600 }, { width: 1000, height: 500 });
    expect(box.width).toBeCloseTo(400);
    expect(box.height).toBeCloseTo(200);
    expect(box.left).toBeCloseTo(0);
    expect(box.top).toBeCloseTo(200);
  });

  it('round-trips container <-> normalized coordinates with zoom and pan', () => {
    const container = { width: 800, height: 600 };
    const image = { width: 1600, height: 800 };
    const transform = { zoom: 2, panX: 40, panY: -30 };

    const original = { x: 0.72, y: 0.35 };
    const screen = normalizedToContainerPoint(original, container, image, transform);
    const back = containerPointToNormalized(screen.x, screen.y, container, image, transform);

    expect(back.insideImage).toBe(true);
    expect(back.point.x).toBeCloseTo(original.x, 5);
    expect(back.point.y).toBeCloseTo(original.y, 5);
  });

  it('detects clicks outside letterboxed image area', () => {
    const container = { width: 400, height: 600 };
    const image = { width: 1000, height: 500 }; // rendered y from 200..400
    const topClick = containerPointToNormalized(200, 50, container, image);
    expect(topClick.insideImage).toBe(false);
    expect(topClick.point.y).toBe(0);
  });

  it('computes resolution-independent distance relative to shorter image side', () => {
    const image = { width: 2000, height: 1000 }; // aspect = 2
    const a = { x: 0.5, y: 0.5 };
    const b = { x: 0.53, y: 0.5 }; // dx = 0.03 * 2 = 0.06 of shorter side
    const dist = getShorterSideNormalizedDistance(a, b, image);
    expect(dist).toBeCloseTo(0.06, 5);

    const radiusPx = getToleranceRadiusPx(0.06, { width: 800, height: 600 }, image, 1);
    // contained image is 800x400 -> shorter side is 400 -> 0.06 * 400 = 24px
    expect(radiusPx).toBeCloseTo(24, 5);
  });
});
