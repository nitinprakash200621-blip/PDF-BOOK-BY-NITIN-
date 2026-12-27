import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Loader2} from 'lucide-react';
import {
  ActiveBookController,
  AnnotationTool,
  PageAnnotation,
  PageLayoutMode,
  PaperTheme,
} from '../types';
import {PageAnnotationLayer} from './PageAnnotationLayer';
import {PageSelectionLayer} from './PageSelectionLayer';

interface FlipBookViewerProps {
  book: ActiveBookController;
  currentPage: number;
  layoutMode: PageLayoutMode;
  paperTheme: PaperTheme;
  zoom: number;
  isNarrating: boolean;
  narratingPage: number | null;
  flipTrigger: {id: number; dir: 'next' | 'prev'} | null;
  annotations: PageAnnotation[];
  annotationTool: AnnotationTool;
  annotationColor: string;
  onAddAnnotation: (item: PageAnnotation) => void;
  onRemoveAnnotation: (id: string) => void;
  onZoomChange: (nextZoom: number) => void;
  selectionMode?: boolean;
  onCropSelected?: (pageNumber: number, croppedDataUrl: string) => void;
  onCenterTap?: () => void;
  showNavChevrons?: boolean;
  onPageChange: (nextPage: number, direction?: 'next' | 'prev') => void;
  onFlipSound: (direction: 'next' | 'prev') => void;
}

interface FlipState {
  active: boolean;
  direction: 'next' | 'prev';
  fromAnchor: number; // In double mode: left page of spread; in single mode: current page
  toAnchor: number;
  angle: number; // Current degrees (0 -> -180 for next, 0 -> 180 for prev in double; 0 -> -108 in single)
  dragging: boolean;
  animating: boolean;
}

const PAPER_FILTER_STYLE: Record<PaperTheme, string> = {
  daylight: 'none',
  ivory: 'sepia(0.08) brightness(0.99) contrast(1.01)',
  sepia: 'sepia(0.28) brightness(0.95) contrast(0.98)',
  night: 'invert(0.89) hue-rotate(180deg) brightness(0.94) contrast(0.94)',
};

const PAPER_BG_CLASS: Record<PaperTheme, string> = {
  daylight: 'bg-[#FFFFFF]',
  ivory: 'bg-[#FCF9F2]',
  sepia: 'bg-[#F2E6CE]',
  night: 'bg-[#1E2128]',
};

export function normalizeAnchor(page: number, mode: PageLayoutMode, total: number): number {
  const clamped = Math.max(1, Math.min(total, page));
  if (mode === 'single') return clamped;
  // Pair spreads as [1,2], [3,4], [5,6]... matching the user's sketch directly
  return clamped % 2 === 1 ? clamped : clamped - 1;
}

export const FlipBookViewer: React.FC<FlipBookViewerProps> = ({
  book,
  currentPage,
  layoutMode,
  paperTheme,
  zoom,
  isNarrating,
  narratingPage,
  flipTrigger,
  annotations,
  annotationTool,
  annotationColor,
  onAddAnnotation,
  onRemoveAnnotation,
  onZoomChange,
  selectionMode = false,
  onCropSelected,
  onCenterTap,
  showNavChevrons = false,
  onPageChange,
  onFlipSound,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({w: 960, h: 620});
  const [pageImages, setPageImages] = useState<Record<number, string>>({});
  const [loadingPages, setLoadingPages] = useState<Record<number, boolean>>({});
  const [flip, setFlip] = useState<FlipState | null>(null);
  const dragStartRef = useRef<{
    x: number;
    pointerId: number;
    direction: 'next' | 'prev';
    moved: boolean;
  } | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const lastHandledTriggerRef = useRef<number | null>(null);

  const anchor = useMemo(
    () => normalizeAnchor(currentPage, layoutMode, book.pageCount),
    [currentPage, layoutMode, book.pageCount],
  );

  // Observe available stage size for razor-sharp book fitting
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({w: rect.width, h: rect.height});
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute exact page dimensions filling Phone, Tablet, and Laptop screens crisply
  const pageDims = useMemo(() => {
    const aspect = Math.max(0.55, Math.min(2.1, book.aspectRatio || 1.414));
    const isPhone = viewportSize.w < 640;
    const isTablet = viewportSize.w >= 640 && viewportSize.w < 1024;
    const horizontalPadding = isPhone ? 10 : isTablet ? 28 : 56;
    const verticalPadding = isPhone ? 12 : isTablet ? 18 : 22;
    const availW = Math.max(220, viewportSize.w - horizontalPadding);
    const availH = Math.max(240, viewportSize.h - verticalPadding);

    const spreadMultiplier = layoutMode === 'double' ? 2 : 1;
    const maxPageWByWidth = availW / spreadMultiplier;
    const maxPageWByHeight = availH / aspect;

    const basePageW = Math.floor(Math.min(maxPageWByWidth, maxPageWByHeight));
    const pageW = Math.round(basePageW * zoom);
    const pageH = Math.round(pageW * aspect);
    return {pageW, pageH};
  }, [book.aspectRatio, layoutMode, viewportSize.h, viewportSize.w, zoom]);

  // Preload visible + adjacent spread pages so every flip is instantaneous
  useEffect(() => {
    setPageImages({});
    setLoadingPages({});
  }, [book.id]);

  const pagesToPreload = useMemo(() => {
    const set = new Set<number>();
    const add = (p: number) => {
      if (p >= 1 && p <= book.pageCount) set.add(p);
    };
    if (layoutMode === 'double') {
      add(anchor - 2);
      add(anchor - 1);
      add(anchor);
      add(anchor + 1);
      add(anchor + 2);
      add(anchor + 3);
      add(anchor + 4);
    } else {
      add(anchor - 2);
      add(anchor - 1);
      add(anchor);
      add(anchor + 1);
      add(anchor + 2);
    }
    return Array.from(set);
  }, [anchor, book.pageCount, layoutMode]);

  const renderBucketWidth = useMemo(() => {
    const raw = Math.max(600, Math.min(2200, pageDims.pageW));
    return Math.round(raw / 280) * 280;
  }, [pageDims.pageW]);

  // Ctrl + Mouse Wheel & two-finger Pinch-to-Zoom for laptop, tablet, and phone
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      const next = Math.max(0.5, Math.min(3.0, Number((zoom + delta).toFixed(2))));
      if (next !== zoom) onZoomChange(next);
    };

    let pinchStartDist: number | null = null;
    let pinchStartZoom = zoom;
    const getDist = (touches: TouchList) =>
      Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY,
      );
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = getDist(e.touches);
        pinchStartZoom = zoom;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist && pinchStartDist > 20) {
        e.preventDefault();
        const scale = getDist(e.touches) / pinchStartDist;
        const next = Math.max(0.5, Math.min(3.0, Number((pinchStartZoom * scale).toFixed(2))));
        onZoomChange(next);
      }
    };
    const onTouchEnd = () => {
      pinchStartDist = null;
    };

    el.addEventListener('wheel', onWheel, {passive: false});
    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', onTouchEnd, {passive: true});
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [onZoomChange, zoom]);

  const renderedBucketRef = useRef<number>(renderBucketWidth);
  useEffect(() => {
    if (renderBucketWidth > renderedBucketRef.current + 120) {
      renderedBucketRef.current = renderBucketWidth;
      setPageImages({});
    }
  }, [renderBucketWidth]);

  useEffect(() => {
    let cancelled = false;

    for (const pageNum of pagesToPreload) {
      if (pageImages[pageNum]) continue;
      setLoadingPages((prev) => (prev[pageNum] ? prev : {...prev, [pageNum]: true}));
      book
        .renderPage(pageNum, renderBucketWidth)
        .then((res) => {
          if (cancelled) return;
          setPageImages((prev) => ({...prev, [pageNum]: res.dataUrl}));
          setLoadingPages((prev) => {
            if (!prev[pageNum]) return prev;
            const next = {...prev};
            delete next[pageNum];
            return next;
          });
        })
        .catch(() => {
          if (cancelled) return;
          setLoadingPages((prev) => {
            const next = {...prev};
            delete next[pageNum];
            return next;
          });
        });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, pagesToPreload, renderBucketWidth]);

  const step = layoutMode === 'double' ? 2 : 1;
  const canGoPrev = anchor > 1;
  const canGoNext =
    layoutMode === 'double' ? anchor + 2 <= book.pageCount : anchor + 1 <= book.pageCount;

  const commitFlip = useCallback(
    (direction: 'next' | 'prev', startAngle = 0) => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
      const fromAnchor = anchor;
      const toAnchor = direction === 'next' ? anchor + step : anchor - step;
      if (toAnchor < 1 || toAnchor > book.pageCount) return;

      onFlipSound(direction);

      // Initialize turning leaf at startAngle, then animate smoothly to final angle
      const targetAngle =
        layoutMode === 'double'
          ? direction === 'next'
            ? -180
            : 180
          : direction === 'next'
          ? -105
          : 0;

      setFlip({
        active: true,
        direction,
        fromAnchor,
        toAnchor,
        angle:
          layoutMode === 'single' && direction === 'prev' && startAngle === 0
            ? -105
            : startAngle,
        dragging: false,
        animating: false,
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setFlip((prev) =>
            prev
              ? {
                  ...prev,
                  angle: targetAngle,
                  animating: true,
                }
              : null,
          );
        });
      });

      const durationMs = layoutMode === 'double' ? 580 : 440;
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        setFlip(null);
        onPageChange(toAnchor, direction);
      }, durationMs);
    },
    [anchor, book.pageCount, layoutMode, onFlipSound, onPageChange, step],
  );

  // External flip trigger (keyboard arrows, auto-turn voice narration, toolbar buttons)
  useEffect(() => {
    if (!flipTrigger || flipTrigger.id === lastHandledTriggerRef.current) return;
    lastHandledTriggerRef.current = flipTrigger.id;
    if (flipTrigger.dir === 'next' && canGoNext) {
      commitFlip('next');
    } else if (flipTrigger.dir === 'prev' && canGoPrev) {
      commitFlip('prev');
    }
  }, [canGoNext, canGoPrev, commitFlip, flipTrigger]);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
    };
  }, []);

  // Pointer drag-to-turn interaction directly on the book surface (disabled while underlining or selecting lines)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (annotationTool !== 'none' || selectionMode) return;
    if (e.button !== 0 || flip?.animating) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    const direction: 'next' | 'prev' = relX >= 0.5 ? 'next' : 'prev';
    if (direction === 'next' && !canGoNext) return;
    if (direction === 'prev' && !canGoPrev) return;

    dragStartRef.current = {
      x: e.clientX,
      pointerId: e.pointerId,
      direction,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStartRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    const dx = e.clientX - ds.x;
    if (Math.abs(dx) < 8 && !ds.moved) return;
    ds.moved = true;

    const span = Math.max(180, pageDims.pageW * 0.9);
    const toAnchor = ds.direction === 'next' ? anchor + step : anchor - step;

    if (layoutMode === 'double') {
      const progress =
        ds.direction === 'next'
          ? Math.max(0, Math.min(1, -dx / span))
          : Math.max(0, Math.min(1, dx / span));
      const angle = ds.direction === 'next' ? -progress * 180 : progress * 180;
      setFlip({
        active: true,
        direction: ds.direction,
        fromAnchor: anchor,
        toAnchor,
        angle,
        dragging: true,
        animating: false,
      });
    } else {
      const progress =
        ds.direction === 'next'
          ? Math.max(0, Math.min(1, -dx / span))
          : Math.max(0, Math.min(1, dx / span));
      const angle =
        ds.direction === 'next' ? -progress * 105 : -(1 - progress) * 105;
      setFlip({
        active: true,
        direction: ds.direction,
        fromAnchor: anchor,
        toAnchor,
        angle,
        dragging: true,
        animating: false,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStartRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    // Simple tap without dragging: center zone toggles reading controls; edges flip pages
    if (!ds.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (onCenterTap && relX > 0.28 && relX < 0.72) {
        onCenterTap();
        return;
      }
      commitFlip(ds.direction);
      return;
    }

    const dx = e.clientX - ds.x;
    const threshold = Math.min(90, pageDims.pageW * 0.22);
    const shouldComplete =
      ds.direction === 'next' ? dx < -threshold : dx > threshold;

    if (shouldComplete && flip) {
      commitFlip(ds.direction, flip.angle);
    } else if (flip) {
      // Snap softly back to resting state
      const restAngle =
        layoutMode === 'single' && ds.direction === 'prev' ? -105 : 0;
      setFlip({...flip, dragging: false, animating: true, angle: restAngle});
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        setFlip(null);
      }, 240);
    }
  };

  // Renders a crisp page sheet face (real PDF image, blank cover endpaper, or subtle loading shimmer)
  const renderPageFace = (pageNum: number | null, side: 'left' | 'right' | 'single') => {
    const bgClass = PAPER_BG_CLASS[paperTheme];
    const cornerRound =
      side === 'left'
        ? 'rounded-l-[4px]'
        : side === 'right'
        ? 'rounded-r-[4px]'
        : 'rounded-[4px]';

    if (pageNum === null || pageNum < 1 || pageNum > book.pageCount) {
      return (
        <div
          className={`w-full h-full ${bgClass} ${cornerRound} flex flex-col items-center justify-center relative select-none`}
        >
          <div className="w-12 h-px bg-black/10 dark:bg-white/15 mb-3" />
          <span className="text-xs tracking-wide text-[var(--ink-muted)] opacity-60">
            End of book
          </span>
        </div>
      );
    }

    const src = pageImages[pageNum];
    const isLoading = loadingPages[pageNum] || !src;
    const isActiveReadPage = isNarrating && narratingPage === pageNum;
    const pageAnnotations = annotations.filter((a) => a.page === pageNum);

    return (
      <div
        className={`w-full h-full ${bgClass} ${cornerRound} relative overflow-hidden select-none ${
          isActiveReadPage ? 'ring-2 ring-inset ring-[var(--accent)]/60' : ''
        }`}
      >
        {src ? (
          <img
            src={src}
            alt={`Page ${pageNum}`}
            draggable={false}
            style={{filter: PAPER_FILTER_STYLE[paperTheme]}}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[var(--ink-muted)]">
            <Loader2 className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''} opacity-50`} />
            <span className="text-xs font-mono-num">Page {pageNum}</span>
          </div>
        )}

        {/* Saved & interactive underline/highlight/pen annotations locked to page geometry */}
        <PageAnnotationLayer
          bookId={book.id}
          pageNumber={pageNum}
          annotations={pageAnnotations}
          activeTool={annotationTool}
          activeColor={annotationColor}
          paperTheme={paperTheme}
          interactive={!flip?.active && !selectionMode}
          onAddAnnotation={onAddAnnotation}
          onRemoveAnnotation={onRemoveAnnotation}
        />

        {/* Drag-to-select region overlay for reading & explaining exact chosen lines */}
        {selectionMode && onCropSelected && src && (
          <PageSelectionLayer
            pageNumber={pageNum}
            imageSrc={src}
            active={!flip?.active && selectionMode}
            onCropSelected={onCropSelected}
          />
        )}

        {/* Realistic subtle spine fold shadow inside double-page spreads */}
        {side === 'left' && (
          <div className="pointer-events-none absolute inset-0 spine-shadow-left z-20" />
        )}
        {side === 'right' && (
          <div className="pointer-events-none absolute inset-0 spine-shadow-right z-20" />
        )}

        {/* Subtle corner label matching user's sketch cleanly */}
        <span
          className={`pointer-events-none absolute bottom-2 text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.08] text-[var(--ink-muted)] opacity-0 group-hover/book:opacity-85 transition-opacity z-20 ${
            side === 'right' ? 'right-2.5' : 'left-2.5'
          }`}
        >
          {pageNum} Page
        </span>
      </div>
    );
  };

  // Compute which pages sit on base layer vs turning leaf during double-page flip
  const renderDoubleSpread = () => {
    const baseLeftPage =
      flip && flip.active && flip.direction === 'prev'
        ? flip.toAnchor
        : anchor;
    const baseRightPage =
      flip && flip.active && flip.direction === 'next'
        ? flip.toAnchor + 1 <= book.pageCount
          ? flip.toAnchor + 1
          : null
        : anchor + 1 <= book.pageCount
        ? anchor + 1
        : null;

    // Normalized turn progress (0..1) for realistic moving shadow sweep
    const turnProgress = flip ? Math.min(1, Math.abs(flip.angle) / 180) : 0;
    const shadowPeak = Math.sin(turnProgress * Math.PI);

    return (
      <div
        className={`book-3d-shell group/book flex relative ${
          annotationTool === 'none' && !selectionMode ? 'cursor-pointer touch-none' : ''
        }`}
        style={{
          width: `${pageDims.pageW * 2}px`,
          height: `${pageDims.pageH}px`,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* Left base page ("1 Page") */}
        <div
          className="relative paper-stack-left rounded-l-[4px] overflow-hidden border-r border-black/[0.06] dark:border-white/[0.08]"
          style={{width: `${pageDims.pageW}px`, height: `${pageDims.pageH}px`}}
        >
          {renderPageFace(baseLeftPage, 'left')}
          {flip?.active && flip.direction === 'prev' && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to left, rgba(0,0,0,${shadowPeak * 0.24}), transparent 65%)`,
              }}
            />
          )}
        </div>

        {/* Right base page ("2 Page") */}
        <div
          className="relative paper-stack-right rounded-r-[4px] overflow-hidden"
          style={{width: `${pageDims.pageW}px`, height: `${pageDims.pageH}px`}}
        >
          {renderPageFace(baseRightPage, 'right')}
          {flip?.active && flip.direction === 'next' && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to right, rgba(0,0,0,${shadowPeak * 0.24}), transparent 65%)`,
              }}
            />
          )}
        </div>

        {/* Crisp center bookbinding spine crease line */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] z-20"
          style={{
            background:
              paperTheme === 'night'
                ? 'linear-gradient(to right, rgba(0,0,0,0.6), rgba(255,255,255,0.06), rgba(0,0,0,0.6))'
                : 'linear-gradient(to right, rgba(28,22,16,0.16), rgba(255,255,255,0.45), rgba(28,22,16,0.16))',
          }}
        />

        {/* Animated 3D turning leaf */}
        {flip?.active && flip.direction === 'next' && (
          <div
            className="book-leaf z-30"
            style={{
              left: '50%',
              width: `${pageDims.pageW}px`,
              transformOrigin: 'left center',
              transform: `rotateY(${flip.angle}deg)`,
              transition: flip.animating
                ? 'transform 560ms cubic-bezier(0.24, 0.76, 0.22, 1)'
                : 'none',
            }}
          >
            {/* Front face: current right page lifting away */}
            <div className="book-leaf-front rounded-r-[4px] shadow-2xl">
              {renderPageFace(
                flip.fromAnchor + 1 <= book.pageCount ? flip.fromAnchor + 1 : null,
                'right',
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(to right, rgba(0,0,0,${shadowPeak * 0.16}), rgba(255,255,255,${shadowPeak * 0.12}) 45%, rgba(0,0,0,${shadowPeak * 0.14}))`,
                }}
              />
            </div>
            {/* Back face: upcoming left page landing on the left side */}
            <div className="book-leaf-back rounded-l-[4px] shadow-2xl">
              {renderPageFace(flip.toAnchor, 'left')}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(to left, rgba(0,0,0,${shadowPeak * 0.14}), rgba(255,255,255,${shadowPeak * 0.1}) 50%, rgba(0,0,0,${shadowPeak * 0.12}))`,
                }}
              />
            </div>
          </div>
        )}

        {flip?.active && flip.direction === 'prev' && (
          <div
            className="book-leaf z-30"
            style={{
              left: 0,
              width: `${pageDims.pageW}px`,
              transformOrigin: 'right center',
              transform: `rotateY(${flip.angle}deg)`,
              transition: flip.animating
                ? 'transform 560ms cubic-bezier(0.24, 0.76, 0.22, 1)'
                : 'none',
            }}
          >
            {/* Front face: current left page sweeping right */}
            <div className="book-leaf-front rounded-l-[4px] shadow-2xl">
              {renderPageFace(flip.fromAnchor, 'left')}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(to left, rgba(0,0,0,${shadowPeak * 0.16}), rgba(255,255,255,${shadowPeak * 0.12}) 45%, rgba(0,0,0,${shadowPeak * 0.14}))`,
                }}
              />
            </div>
            {/* Back face: previous right page landing on the right */}
            <div className="book-leaf-back rounded-r-[4px] shadow-2xl">
              {renderPageFace(
                flip.toAnchor + 1 <= book.pageCount ? flip.toAnchor + 1 : null,
                'right',
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(to right, rgba(0,0,0,${shadowPeak * 0.14}), rgba(255,255,255,${shadowPeak * 0.1}) 50%, rgba(0,0,0,${shadowPeak * 0.12}))`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  // Single centered portrait page view ("1 Page" matching bottom sketch)
  const renderSinglePage = () => {
    const basePage =
      flip?.active && flip.direction === 'next' ? flip.toAnchor : anchor;
    const leafPage =
      flip?.active && flip.direction === 'prev' ? flip.toAnchor : flip?.fromAnchor ?? anchor;
    const turnProgress = flip ? Math.min(1, Math.abs(flip.angle) / 105) : 0;

    return (
      <div
        className={`book-3d-shell group/book relative ${
          annotationTool === 'none' && !selectionMode ? 'cursor-pointer touch-none' : ''
        }`}
        style={{
          width: `${pageDims.pageW}px`,
          height: `${pageDims.pageH}px`,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* Base sheet */}
        <div className="w-full h-full paper-stack-single rounded-[4px] overflow-hidden relative">
          {renderPageFace(basePage, 'single')}
        </div>

        {/* Flipping leaf sweeping smoothly from left margin */}
        {flip?.active && (
          <div
            className="book-leaf z-30 rounded-[4px] overflow-hidden"
            style={{
              left: 0,
              width: `${pageDims.pageW}px`,
              transformOrigin: 'left center',
              transform: `rotateY(${flip.angle}deg)`,
              opacity: Math.max(0.18, 1 - Math.pow(turnProgress, 2.2)),
              transition: flip.animating
                ? 'transform 420ms cubic-bezier(0.24, 0.76, 0.22, 1), opacity 420ms ease'
                : 'none',
            }}
          >
            <div className="w-full h-full shadow-2xl relative rounded-[4px] overflow-hidden">
              {renderPageFace(leafPage, 'single')}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(to left, rgba(0,0,0,${turnProgress * 0.28}), rgba(255,255,255,${turnProgress * 0.08}) 50%, transparent)`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex-1 min-w-0 h-full overflow-hidden">
      {/* Left turn button — quiet when controls hidden, crisp when open */}
      <button
        type="button"
        onClick={() => commitFlip('prev')}
        disabled={!canGoPrev}
        aria-label="Previous page"
        title="Previous page (Left arrow)"
        className={`flex items-center justify-center absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-40 w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-[var(--surface-elevated)]/90 backdrop-blur text-[var(--ink)] shadow-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          !showNavChevrons ? 'opacity-0 pointer-events-none sm:opacity-35 sm:pointer-events-auto sm:hover:opacity-100' : 'opacity-100'
        } ${
          canGoPrev
            ? 'hover:scale-105 hover:border-[var(--accent)]/40 cursor-pointer'
            : '!opacity-0 !pointer-events-none'
        }`}
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {/* Scrollable full-screen 3D Book canvas */}
      <div
        ref={containerRef}
        className="w-full h-full overflow-auto thin-scroll flex book-stage px-1 sm:px-2 py-1.5 sm:py-2"
      >
        <div className="m-auto flex flex-col items-center shrink-0">
          {layoutMode === 'double' ? renderDoubleSpread() : renderSinglePage()}
        </div>
      </div>

      {/* Right turn button — quiet when controls hidden, crisp when open */}
      <button
        type="button"
        onClick={() => commitFlip('next')}
        disabled={!canGoNext}
        aria-label="Next page"
        title="Next page (Right arrow)"
        className={`flex items-center justify-center absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-40 w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-[var(--surface-elevated)]/90 backdrop-blur text-[var(--ink)] shadow-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          !showNavChevrons ? 'opacity-0 pointer-events-none sm:opacity-35 sm:pointer-events-auto sm:hover:opacity-100' : 'opacity-100'
        } ${
          canGoNext
            ? 'hover:scale-105 hover:border-[var(--accent)]/40 cursor-pointer'
            : '!opacity-0 !pointer-events-none'
        }`}
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
};
