import { describe, expect, it } from 'vitest';
import {
  evaluatePointAgainstStructure,
  getStructurePoints,
  withStructurePoints,
} from './structurePoints';

describe('structurePoints utilities', () => {
  it('reads legacy single point and multi-point arrays uniformly', () => {
    expect(getStructurePoints({ point: { x: 0.2, y: 0.3 } })).toEqual([{ x: 0.2, y: 0.3 }]);
    expect(
      getStructurePoints({
        point: { x: 0.1, y: 0.1 },
        points: [
          { x: 0.2, y: 0.3 },
          { x: 0.8, y: 0.3 },
        ],
      }),
    ).toEqual([
      { x: 0.2, y: 0.3 },
      { x: 0.8, y: 0.3 },
    ]);
  });

  it('stores points array and syncs primary point', () => {
    const updated = withStructurePoints(
      { id: '1', name: 'Ren', status: 'pending' },
      [
        { x: 0.3, y: 0.5 },
        { x: 0.7, y: 0.5 },
      ],
    );
    expect(updated.status).toBe('mapped');
    expect(updated.point).toEqual({ x: 0.3, y: 0.5 });
    expect(updated.points).toHaveLength(2);
  });

  it('evaluates user click against the closest reference point', () => {
    const refs = [
      { x: 0.2, y: 0.5 },
      { x: 0.8, y: 0.5 },
    ];
    const res = evaluatePointAgainstStructure(
      { x: 0.78, y: 0.5 },
      refs,
      { width: 1000, height: 1000 },
    );
    expect(res.closestPoint).toEqual({ x: 0.8, y: 0.5 });
    expect(res.distance).toBeCloseTo(0.02, 5);
  });
});
