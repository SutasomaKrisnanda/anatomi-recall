import type { AnatomicalPoint, AnatomicalStructure } from '../types/anatomy';
import { getShorterSideNormalizedDistance, type ImageDimensions } from './coordinates';

/**
 * Returns all normalized points associated with a structure,
 * supporting both the legacy `point` field and the multi-point `points` array.
 */
export function getStructurePoints(structure: Pick<AnatomicalStructure, 'point' | 'points'>): AnatomicalPoint[] {
  if (structure.points && structure.points.length > 0) {
    return structure.points;
  }
  if (structure.point) {
    return [structure.point];
  }
  return [];
}

/**
 * Produces normalized fields to store on an AnatomicalStructure for a list of points.
 */
export function withStructurePoints(
  structure: AnatomicalStructure,
  points: AnatomicalPoint[],
): AnatomicalStructure {
  if (points.length === 0) {
    return {
      ...structure,
      point: undefined,
      points: undefined,
    };
  }
  return {
    ...structure,
    status: 'mapped',
    point: points[0],
    points: [...points],
  };
}

/**
 * Evaluates a user's selected point against all reference points of a structure.
 * Returns the closest reference point and its normalized shorter-side distance.
 */
export function evaluatePointAgainstStructure(
  selectedPoint: AnatomicalPoint,
  referencePoints: AnatomicalPoint[],
  imageDims: ImageDimensions,
): { closestPoint: AnatomicalPoint; distance: number } {
  let closestPoint = referencePoints[0];
  let minDistance = getShorterSideNormalizedDistance(selectedPoint, closestPoint, imageDims);

  for (let i = 1; i < referencePoints.length; i += 1) {
    const candidate = referencePoints[i];
    const dist = getShorterSideNormalizedDistance(selectedPoint, candidate, imageDims);
    if (dist < minDistance) {
      minDistance = dist;
      closestPoint = candidate;
    }
  }

  return { closestPoint, distance: minDistance };
}
