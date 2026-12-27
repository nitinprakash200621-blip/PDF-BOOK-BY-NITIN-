import React, {useRef, useState} from 'react';
import {
  AnnotationTool,
  NormalizedPoint,
  PageAnnotation,
  PaperTheme,
} from '../types';

interface PageAnnotationLayerProps {
  bookId: string;
  pageNumber: number;
  annotations: PageAnnotation[];
  activeTool: AnnotationTool;
  activeColor: string;
  paperTheme: PaperTheme;
  interactive: boolean;
  onAddAnnotation: (item: PageAnnotation) => void;
  onRemoveAnnotation: (id: string) => void;
}

function buildSmoothPath(points: NormalizedPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x * 1000} ${p.y * 1000} L ${p.x * 1000 + 0.1} ${p.y * 1000}`;
  }
  if (points.length === 2) {
    const [a, b] = points;
    return `M ${a.x * 1000} ${a.y * 1000} L ${b.x * 1000} ${b.y * 1000}`;
  }
  let d = `M ${points[0].x * 1000} ${points[0].y * 1000}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const mx = ((curr.x + next.x) / 2) * 1000;
    const my = ((curr.y + next.y) / 2) * 1000;
    d += ` Q ${curr.x * 1000} ${curr.y * 1000} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x * 1000} ${last.y * 1000}`;
  return d;
}

export const PageAnnotationLayer: React.FC<PageAnnotationLayerProps> = ({
  bookId,
  pageNumber,
  annotations,
  activeTool,
  activeColor,
  paperTheme,
  interactive,
  onAddAnnotation,
  onRemoveAnnotation,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const drawingRef = useRef<{
    pointerId: number;
    start: NormalizedPoint;
    points: NormalizedPoint[];
  } | null>(null);
  const [draft, setDraft] = useState<{
    kind: 'underline' | 'highlight' | 'pen';
    points: NormalizedPoint[];
  } | null>(null);

  const canDraw =
    interactive &&
    (activeTool === 'underline' ||
      activeTool === 'highlight' ||
      activeTool === 'pen');
  const isEraser = interactive && activeTool === 'eraser';

  const getNormalizedPoint = (
    e: React.PointerEvent<SVGSVGElement>,
  ): NormalizedPoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || activeTool === 'none') return;
    // Stop FlipBookViewer from treating annotation strokes as page turns
    e.stopPropagation();

    if (!canDraw) return;
    if (e.button !== 0) return;

    const pt = getNormalizedPoint(e);
    drawingRef.current = {
      pointerId: e.pointerId,
      start: pt,
      points: [pt],
    };
    setDraft({
      kind: activeTool as 'underline' | 'highlight' | 'pen',
      points: [pt, pt],
    });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drawingRef.current;
    if (!d || d.pointerId !== e.pointerId || !canDraw) return;
    e.stopPropagation();

    const pt = getNormalizedPoint(e);
    if (activeTool === 'underline' || activeTool === 'highlight') {
      // Auto-level horizontal ruler snap so underlines and highlights sit cleanly on text lines
      const dy = Math.abs(pt.y - d.start.y);
      const snappedEnd: NormalizedPoint =
        dy < 0.032 ? {x: pt.x, y: d.start.y} : pt;
      d.points = [d.start, snappedEnd];
      setDraft({
        kind: activeTool,
        points: d.points,
      });
    } else {
      const prev = d.points[d.points.length - 1];
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.004) {
        d.points = [...d.points, pt];
        setDraft({
          kind: 'pen',
          points: d.points,
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drawingRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    drawingRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const pts = d.points;
    setDraft(null);
    if (!canDraw || pts.length < 2) return;

    const span =
      activeTool === 'pen'
        ? pts.length
        : Math.hypot(
            pts[1].x - pts[0].x,
            pts[1].y - pts[0].y,
          );
    if (activeTool !== 'pen' && span < 0.015) return;

    onAddAnnotation({
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      bookId,
      page: pageNumber,
      kind: activeTool as 'underline' | 'highlight' | 'pen',
      color: activeColor,
      points: pts,
      thickness:
        activeTool === 'highlight' ? 24 : activeTool === 'underline' ? 4.2 : 3.2,
      createdAt: Date.now(),
    });
  };

  const renderStroke = (
    item: Pick<PageAnnotation, 'kind' | 'color' | 'points' | 'thickness'>,
    key: string,
    erasable = false,
    onErase?: () => void,
  ) => {
    const d = buildSmoothPath(item.points);
    const isHighlight = item.kind === 'highlight';
    const isUnderline = item.kind === 'underline';
    const strokeWidth = item.thickness ?? (isHighlight ? 24 : isUnderline ? 4.2 : 3.2);
    const opacity = isHighlight
      ? paperTheme === 'night'
        ? 0.36
        : 0.38
      : 0.92;

    return (
      <g
        key={key}
        onClick={
          erasable && onErase
            ? (e) => {
                e.stopPropagation();
                onErase();
              }
            : undefined
        }
        className={
          erasable ? 'cursor-pointer hover:opacity-35 transition-opacity' : ''
        }
        style={{
          pointerEvents: erasable ? 'stroke' : 'none',
          mixBlendMode:
            isHighlight && paperTheme !== 'night' ? 'multiply' : 'normal',
        }}
      >
        <path
          d={d}
          fill="none"
          stroke={item.color}
          strokeWidth={strokeWidth}
          strokeOpacity={opacity}
          strokeLinecap={isHighlight ? 'butt' : 'round'}
          strokeLinejoin="round"
        />
        {erasable && (
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(strokeWidth, 22)}
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={
        interactive && activeTool !== 'none'
          ? (e) => e.stopPropagation()
          : undefined
      }
      className={`absolute inset-0 w-full h-full z-10 select-none ${
        canDraw
          ? 'cursor-crosshair pointer-events-auto touch-none'
          : isEraser
          ? 'cursor-pointer pointer-events-auto touch-none'
          : 'pointer-events-none'
      }`}
      aria-label={`Annotations on page ${pageNumber}`}
    >
      {annotations.map((ann) =>
        renderStroke(ann, ann.id, isEraser, () => onRemoveAnnotation(ann.id)),
      )}
      {draft &&
        renderStroke(
          {
            kind: draft.kind,
            color: activeColor,
            points: draft.points,
            thickness:
              draft.kind === 'highlight'
                ? 24
                : draft.kind === 'underline'
                ? 4.2
                : 3.2,
          },
          'draft',
        )}
    </svg>
  );
};
