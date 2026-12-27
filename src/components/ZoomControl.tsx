import React, {useEffect, useRef, useState} from 'react';
import {Maximize, ZoomIn, ZoomOut} from 'lucide-react';

const ZOOM_PRESETS = [0.75, 1, 1.25, 1.5, 2, 2.5, 3];

interface ZoomControlProps {
  zoom: number;
  onChange: (nextZoom: number) => void;
}

export const ZoomControl: React.FC<ZoomControlProps> = ({zoom, onChange}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{top: number; right: number}>({top: 0, right: 12});
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onReposition = () => {
      if (!rootRef.current) return;
      const rect = rootRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', onReposition);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', onReposition);
    };
  }, [open]);

  const clamp = (val: number) => Math.max(0.5, Math.min(3.0, Number(val.toFixed(2))));

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden">
        <button
          type="button"
          onClick={() => onChange(clamp(zoom - 0.15))}
          disabled={zoom <= 0.5}
          aria-label="Zoom out"
          title="Zoom out (-)"
          className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleOpen}
          title="Page zoom options (Ctrl + Scroll)"
          aria-label="Page zoom options"
          aria-expanded={open}
          className="px-2 h-7 min-w-[46px] text-[11px] font-mono-num font-medium text-[var(--ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={() => onChange(clamp(zoom + 0.15))}
          disabled={zoom >= 3.0}
          aria-label="Zoom in"
          title="Zoom in (+)"
          className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      {open && (
        <div
          ref={popoverRef}
          style={{top: `${coords.top}px`, right: `${coords.right}px`}}
          className="fixed w-60 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xl p-3.5 z-50"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--ink)]">
              Page Zoom
            </span>
            <span className="text-xs font-mono-num font-semibold text-[var(--accent)]">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <input
            type="range"
            aria-label="Page zoom level"
            min={0.5}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => onChange(clamp(Number(e.target.value)))}
            className="reader-slider w-full mb-3"
          />

          <button
            type="button"
            onClick={() => {
              onChange(1);
              setOpen(false);
            }}
            className="w-full mb-2.5 flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] hover:border-[var(--accent)]/40 text-xs font-medium text-[var(--ink)] transition-colors"
          >
            <Maximize className="w-3.5 h-3.5 text-[var(--accent)]" />
            Fit to Window (100%)
          </button>

          <div className="grid grid-cols-4 gap-1.5">
            {ZOOM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onChange(preset);
                  setOpen(false);
                }}
                className={`py-1 rounded-md text-[11px] font-mono-num transition-colors ${
                  Math.abs(zoom - preset) < 0.02
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--ink)] hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                }`}
              >
                {Math.round(preset * 100)}%
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-[10px] text-[var(--ink-muted)] text-center">
            Tip: Hold Ctrl + Mouse Wheel to zoom
          </p>
        </div>
      )}
    </div>
  );
};
