import { describe, expect, it } from 'vitest';
import { resolveMarkerLayout } from './markerLayout';

describe('markerLayout collision avoidance', () => {
  it('separates overlapping markers into non-overlapping positions with leader lines', () => {
    const markers = [
      { id: '1', anchorX: 200, anchorY: 200, badgeWidth: 44, badgeHeight: 34 },
      { id: '2', anchorX: 202, anchorY: 201, badgeWidth: 44, badgeHeight: 34 },
      { id: '3', anchorX: 201, anchorY: 203, badgeWidth: 44, badgeHeight: 34 },
    ];

    const result = resolveMarkerLayout(markers, 800, 600);
    expect(result).toHaveLength(3);

    // Verify no two badges overlap
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const dx = Math.abs(result[i].badgeX - result[j].badgeX);
        const dy = Math.abs(result[i].badgeY - result[j].badgeY);
        const overlaps = dx < 44 && dy < 34;
        expect(overlaps).toBe(false);
      }
    }

    // At least two markers should have leader lines because they were pushed away
    expect(result.filter((r) => r.hasLeaderLine).length).toBeGreaterThanOrEqual(2);
  });
});
