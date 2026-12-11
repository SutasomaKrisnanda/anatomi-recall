import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { AnatomicalPoint, StoredImage } from '../../types/anatomy';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import {
  containerPointToNormalized,
  getToleranceRadiusPx,
  normalizedToContainerPoint,
  type ContainerRect,
  type ViewportTransform,
} from '../../utils/coordinates';
import { resolveMarkerLayout } from '../../utils/markerLayout';

export type MarkerVariant =
  | 'default'
  | 'active'
  | 'correct'
  | 'incorrect'
  | 'reference'
  | 'muted';

export interface CanvasMarker {
  id: string;
  label: string;
  shortLabel?: string;
  point: AnatomicalPoint;
  variant?: MarkerVariant;
}

export interface ToleranceRingOverlay {
  center: AnatomicalPoint;
  radius: number;
  correct: boolean;
}

interface AnatomicalImageCanvasProps {
  image: StoredImage | null | undefined;
  markers?: CanvasMarker[];
  draftPoints?: AnatomicalPoint[];
  draftLabel?: string;
  onDraftPointClick?: (index: number) => void;
  toleranceRings?: ToleranceRingOverlay[];
  interactive?: boolean;
  onImageClick?: (point: AnatomicalPoint) => void;
  onMarkerClick?: (markerId: string) => void;
  selectedMarkerId?: string | null;
  minHeightClass?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

function getBadgeClasses(variant: MarkerVariant, isSelected: boolean): string {
  const ring = isSelected ? 'ring-2 ring-offset-1 ring-slate-900' : '';
  switch (variant) {
    case 'active':
      return `bg-teal-700 text-white border-white shadow-md ${ring}`;
    case 'correct':
      return `bg-emerald-600 text-white border-white shadow-md ${ring}`;
    case 'incorrect':
      return `bg-rose-600 text-white border-white shadow-md ${ring}`;
    case 'reference':
      return `bg-teal-700 text-white border-white shadow-md ${ring}`;
    case 'muted':
      return `bg-slate-600/85 text-white border-white/90 shadow-xs ${ring}`;
    default:
      return `bg-white text-slate-900 border-teal-700 shadow-sm hover:bg-teal-50 ${ring}`;
  }
}

export function AnatomicalImageCanvas({
  image,
  markers = [],
  draftPoints = [],
  draftLabel,
  onDraftPointClick,
  toleranceRings = [],
  interactive = true,
  onImageClick,
  onMarkerClick,
  selectedMarkerId = null,
  minHeightClass = 'h-[52vh] min-h-[320px] sm:h-[62vh]',
}: AnatomicalImageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageUrl = useObjectUrl(image?.blob);
  const [containerRect, setContainerRect] = useState<ContainerRect>({ width: 0, height: 0 });
  const [transform, setTransform] = useState<ViewportTransform>({ zoom: 1, panX: 0, panY: 0 });

  // Pointer/gesture tracking refs
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setContainerRect({ width: rect.width, height: rect.height });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset zoom/pan when image changes
  useEffect(() => {
    setTransform({ zoom: 1, panX: 0, panY: 0 });
  }, [image?.id]);

  const clampPan = (panX: number, panY: number, zoom: number): { panX: number; panY: number } => {
    if (zoom <= 1) return { panX: 0, panY: 0 };
    const maxPanX = (containerRect.width * (zoom - 1)) / 2;
    const maxPanY = (containerRect.height * (zoom - 1)) / 2;
    return {
      panX: Math.min(maxPanX, Math.max(-maxPanX, panX)),
      panY: Math.min(maxPanY, Math.max(-maxPanY, panY)),
    };
  };

  const applyZoom = (nextZoomRaw: number) => {
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoomRaw.toFixed(2))));
    setTransform((prev) => {
      const clamped = clampPan(prev.panX, prev.panY, nextZoom);
      return { zoom: nextZoom, ...clamped };
    });
  };

  const resetView = () => setTransform({ zoom: 1, panX: 0, panY: 0 });

  const imageDims = useMemo(
    () => ({ width: image?.width ?? 1, height: image?.height ?? 1 }),
    [image?.width, image?.height],
  );

  // Project markers to screen coordinates and run collision avoidance
  const laidOutMarkers = useMemo(() => {
    if (containerRect.width <= 0 || containerRect.height <= 0 || !image) return [];

    const projected = markers.map((m) => {
      const pos = normalizedToContainerPoint(m.point, containerRect, imageDims, transform);
      const textLen = (m.shortLabel ?? m.label).length;
      const badgeWidth = Math.min(140, Math.max(36, textLen * 7 + 18));
      return {
        id: m.id,
        anchorX: pos.x,
        anchorY: pos.y,
        badgeWidth,
        badgeHeight: 34,
      };
    });

    const layout = resolveMarkerLayout(projected, containerRect.width, containerRect.height);
    const markerMap = new Map(markers.map((m) => [m.id, m]));

    return layout.map((l) => ({
      ...l,
      marker: markerMap.get(l.id)!,
    }));
  }, [markers, containerRect, image, imageDims, transform]);

  const draftScreenPositions = useMemo(() => {
    if (!image || containerRect.width <= 0 || draftPoints.length === 0) return [];
    return draftPoints.map((pt) =>
      normalizedToContainerPoint(pt, containerRect, imageDims, transform),
    );
  }, [draftPoints, image, containerRect, imageDims, transform]);

  const ringOverlays = useMemo(() => {
    if (!image || containerRect.width <= 0 || toleranceRings.length === 0) return [];
    return toleranceRings.map((ring) => {
      const center = normalizedToContainerPoint(
        ring.center,
        containerRect,
        imageDims,
        transform,
      );
      const radiusPx = getToleranceRadiusPx(
        ring.radius,
        containerRect,
        imageDims,
        transform.zoom,
      );
      return { ...center, radiusPx, correct: ring.correct };
    });
  }, [toleranceRings, image, containerRect, imageDims, transform]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!image) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    applyZoom(transform.zoom * factor);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!image) return;
    // Ignore clicks originating on marker buttons or zoom controls
    if ((e.target as HTMLElement).closest('[data-canvas-control="true"]')) {
      return;
    }

    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom: transform.zoom };
      dragStartRef.current = null;
      return;
    }

    if (activePointers.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: transform.panX,
        panY: transform.panY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointers.current.has(e.pointerId)) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartRef.current.dist > 0) {
        const nextZoom = pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist);
        applyZoom(nextZoom);
      }
      return;
    }

    if (activePointers.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 6) {
        dragStartRef.current.moved = true;
      }
      if (transform.zoom > 1 && dragStartRef.current.moved) {
        const clamped = clampPan(
          dragStartRef.current.panX + dx,
          dragStartRef.current.panY + dy,
          transform.zoom,
        );
        setTransform((prev) => ({ ...prev, ...clamped }));
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      pinchStartRef.current = null;
    }

    const drag = dragStartRef.current;
    dragStartRef.current = null;

    if (
      drag &&
      !drag.moved &&
      interactive &&
      onImageClick &&
      containerRef.current &&
      image
    ) {
      const rect = containerRef.current.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const { point, insideImage } = containerPointToNormalized(
        localX,
        localY,
        containerRect,
        imageDims,
        transform,
      );
      if (insideImage) {
        onImageClick(point);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900/95 select-none touch-none ${minHeightClass} ${
        interactive ? 'cursor-crosshair' : 'cursor-default'
      }`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={image?.fileName ?? 'Gambar anatomi'}
          draggable={false}
          style={{
            transform: `translate(${transform.panX}px, ${transform.panY}px) scale(${transform.zoom})`,
            transformOrigin: '50% 50%',
          }}
          className="pointer-events-none h-full w-full object-contain transition-transform duration-75 ease-out"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
          Gambar tidak tersedia
        </div>
      )}

      {/* SVG Layer for Tolerance Ring & Leader Lines */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {ringOverlays.map((ring, idx) => (
          <circle
            key={`ring-${idx}`}
            cx={ring.x}
            cy={ring.y}
            r={ring.radiusPx}
            fill={ring.correct ? 'rgba(16, 185, 129, 0.14)' : 'rgba(13, 148, 136, 0.14)'}
            stroke={ring.correct ? '#10b981' : '#0f766e'}
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        ))}

        {laidOutMarkers.map((item) => (
          <g key={`line-${item.id}`}>
            {item.hasLeaderLine && (
              <>
                <line
                  x1={item.anchorX}
                  y1={item.anchorY}
                  x2={item.badgeX}
                  y2={item.badgeY}
                  stroke="#ffffff"
                  strokeWidth={3}
                  strokeOpacity={0.85}
                />
                <line
                  x1={item.anchorX}
                  y1={item.anchorY}
                  x2={item.badgeX}
                  y2={item.badgeY}
                  stroke="#0f766e"
                  strokeWidth={1.75}
                />
              </>
            )}
            <circle
              cx={item.anchorX}
              cy={item.anchorY}
              r={4.5}
              fill={
                item.marker.variant === 'incorrect'
                  ? '#e11d48'
                  : item.marker.variant === 'correct'
                    ? '#059669'
                    : '#0f766e'
              }
              stroke="#ffffff"
              strokeWidth={1.75}
            />
          </g>
        ))}

        {draftScreenPositions.map((pos, idx) => (
          <g key={`draft-svg-${idx}`}>
            <circle
              cx={pos.x}
              cy={pos.y}
              r={14}
              fill="rgba(13, 148, 136, 0.22)"
              stroke="#14b8a6"
              strokeWidth={2}
            />
            <circle
              cx={pos.x}
              cy={pos.y}
              r={5}
              fill="#0f766e"
              stroke="#ffffff"
              strokeWidth={2}
            />
          </g>
        ))}
      </svg>

      {/* Touchable Marker Buttons */}
      {laidOutMarkers.map((item) => {
        const variant = item.marker.variant ?? 'default';
        const isSelected = selectedMarkerId === item.id;
        const displayText = item.marker.shortLabel ?? item.marker.label;

        return (
          <button
            key={item.id}
            type="button"
            data-canvas-control="true"
            title={item.marker.label}
            aria-label={item.marker.label}
            onClick={(e) => {
              e.stopPropagation();
              onMarkerClick?.(item.id);
            }}
            style={{
              left: `${item.badgeX}px`,
              top: `${item.badgeY}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute z-10 inline-flex min-h-[34px] min-w-[34px] max-w-[150px] items-center justify-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 ${getBadgeClasses(
              variant,
              isSelected,
            )}`}
          >
            <span className="truncate">{displayText}</span>
          </button>
        );
      })}

      {/* Draft Marker Badges (clickable to remove individual point if handler provided) */}
      {draftScreenPositions.map((pos, idx) => {
        const badgeText =
          draftScreenPositions.length > 1
            ? `${draftLabel ? `${draftLabel} ` : ''}#${idx + 1}`
            : (draftLabel ?? `#${idx + 1}`);
        return (
          <button
            key={`draft-badge-${idx}`}
            type="button"
            data-canvas-control="true"
            onClick={(e) => {
              e.stopPropagation();
              onDraftPointClick?.(idx);
            }}
            title={onDraftPointClick ? 'Klik untuk menghapus titik ini' : badgeText}
            style={{
              left: `${pos.x}px`,
              top: `${Math.max(24, pos.y - 20)}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className="absolute z-20 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white shadow-md hover:bg-rose-600 transition-colors"
          >
            {badgeText}
          </button>
        );
      })}

      {/* Zoom Controls */}
      <div
        data-canvas-control="true"
        className="absolute right-3 bottom-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/85 p-1 text-white backdrop-blur-xs"
      >
        <button
          type="button"
          onClick={() => applyZoom(transform.zoom - 0.5)}
          disabled={transform.zoom <= MIN_ZOOM}
          aria-label="Perkecil gambar"
          className="rounded-lg p-2 hover:bg-slate-800 disabled:opacity-40"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center text-xs font-medium tabular-nums">
          {Math.round(transform.zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => applyZoom(transform.zoom + 0.5)}
          disabled={transform.zoom >= MAX_ZOOM}
          aria-label="Perbesar gambar"
          className="rounded-lg p-2 hover:bg-slate-800 disabled:opacity-40"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        {transform.zoom > 1 && (
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset zoom"
            title="Reset Zoom"
            className="rounded-lg p-2 text-teal-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
