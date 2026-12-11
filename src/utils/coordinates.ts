import type { AnatomicalPoint } from '../types/anatomy';

export interface ContainerRect {
  width: number;
  height: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ViewportTransform {
  zoom: number;
  panX: number;
  panY: number;
}

export interface RenderedImageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the unzoomed image rectangle inside a container using `object-fit: contain`.
 */
export function getContainedImageBox(
  container: ContainerRect,
  image: ImageDimensions,
): RenderedImageBox {
  if (
    container.width <= 0 ||
    container.height <= 0 ||
    image.width <= 0 ||
    image.height <= 0
  ) {
    return { left: 0, top: 0, width: container.width, height: container.height };
  }

  const containerAspect = container.width / container.height;
  const imageAspect = image.width / image.height;

  if (imageAspect > containerAspect) {
    const width = container.width;
    const height = width / imageAspect;
    return {
      left: 0,
      top: (container.height - height) / 2,
      width,
      height,
    };
  }

  const height = container.height;
  const width = height * imageAspect;
  return {
    left: (container.width - width) / 2,
    top: 0,
    width,
    height,
  };
}

export function clampNormalized(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function clampPoint(point: AnatomicalPoint): AnatomicalPoint {
  return {
    x: clampNormalized(point.x),
    y: clampNormalized(point.y),
  };
}

/**
 * Converts a pointer position (relative to the container's top-left corner)
 * into normalized [0, 1] image coordinates, accounting for `object-fit: contain`
 * and active center-origin zoom & pan.
 */
export function containerPointToNormalized(
  localX: number,
  localY: number,
  container: ContainerRect,
  image: ImageDimensions,
  transform: ViewportTransform = { zoom: 1, panX: 0, panY: 0 },
): { point: AnatomicalPoint; insideImage: boolean } {
  const box = getContainedImageBox(container, image);
  const cx = container.width / 2;
  const cy = container.height / 2;
  const zoom = Math.max(1, transform.zoom);

  const unzoomedX = (localX - transform.panX - cx) / zoom + cx;
  const unzoomedY = (localY - transform.panY - cy) / zoom + cy;

  const rawX = box.width > 0 ? (unzoomedX - box.left) / box.width : 0;
  const rawY = box.height > 0 ? (unzoomedY - box.top) / box.height : 0;

  const insideImage = rawX >= 0 && rawX <= 1 && rawY >= 0 && rawY <= 1;

  return {
    point: {
      x: clampNormalized(rawX),
      y: clampNormalized(rawY),
    },
    insideImage,
  };
}

/**
 * Converts normalized [0, 1] image coordinates into container-relative pixel coordinates,
 * accounting for `object-fit: contain` and active center-origin zoom & pan.
 */
export function normalizedToContainerPoint(
  point: AnatomicalPoint,
  container: ContainerRect,
  image: ImageDimensions,
  transform: ViewportTransform = { zoom: 1, panX: 0, panY: 0 },
): { x: number; y: number } {
  const box = getContainedImageBox(container, image);
  const unzoomedX = box.left + point.x * box.width;
  const unzoomedY = box.top + point.y * box.height;

  const cx = container.width / 2;
  const cy = container.height / 2;
  const zoom = Math.max(1, transform.zoom);

  return {
    x: cx + (unzoomedX - cx) * zoom + transform.panX,
    y: cy + (unzoomedY - cy) * zoom + transform.panY,
  };
}

/**
 * Computes the distance between two normalized points relative to the image's
 * shorter side, so hit tolerance stays consistent across all screen sizes.
 */
export function getShorterSideNormalizedDistance(
  a: AnatomicalPoint,
  b: AnatomicalPoint,
  image: ImageDimensions,
): number {
  if (image.width <= 0 || image.height <= 0) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  const aspect = image.width / image.height;
  if (aspect >= 1) {
    const dx = (a.x - b.x) * aspect;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }
  const dx = a.x - b.x;
  const dy = (a.y - b.y) / aspect;
  return Math.hypot(dx, dy);
}

/**
 * Returns the pixel radius on screen for a given tolerance fraction of the
 * displayed image's shorter side.
 */
export function getToleranceRadiusPx(
  toleranceRadius: number,
  container: ContainerRect,
  image: ImageDimensions,
  zoom = 1,
): number {
  const box = getContainedImageBox(container, image);
  const shorterSide = Math.min(box.width, box.height);
  return toleranceRadius * shorterSide * Math.max(1, zoom);
}
