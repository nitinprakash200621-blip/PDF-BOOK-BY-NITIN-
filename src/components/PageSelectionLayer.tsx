import React, {useRef, useState} from 'react';

interface PageSelectionLayerProps {
  pageNumber: number;
  imageSrc: string;
  active: boolean;
  onCropSelected: (pageNumber: number, croppedDataUrl: string) => void;
}

interface Box {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

/**
 * Interactive drag-to-select rectangle overlay placed over a rendered PDF page.
 * Crops the exact chosen lines/paragraph from the high-DPI page bitmap so OCR +
 * Hindi explanation works identically on digital AND scanned/photo PDFs.
 */
export const PageSelectionLayer: React.FC<PageSelectionLayerProps> = ({
  pageNumber,
  imageSrc,
  active,
  onCropSelected,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{pointerId: number; x: number; y: number} | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  if (!active || !imageSrc) return null;

  const toNorm = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = toNorm(e);
    startRef.current = {pointerId: e.pointerId, x: p.x, y: p.y};
    setBox({x: p.x, y: p.y, w: 0, h: 0});
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const p = toNorm(e);
    setBox({
      x: Math.min(s.x, p.x),
      y: Math.min(s.y, p.y),
      w: Math.abs(p.x - s.x),
      h: Math.abs(p.y - s.y),
    });
  };

  const handlePointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    e.stopPropagation();
    startRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const finalBox = box;
    setBox(null);
    if (!finalBox || finalBox.w < 0.03 || finalBox.h < 0.015) return;

    // Crop the selected region accurately from the rendered page image with slight padding
    try {
      const img = new Image();
      img.src = imageSrc;
      await new Promise<void>((resolve, reject) => {
        if (img.complete && img.naturalWidth > 0) {
          resolve();
          return;
        }
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image failed to load.'));
      });

      const padX = 0.012;
      const padY = 0.008;
      const sx = Math.max(0, (finalBox.x - padX) * img.naturalWidth);
      const sy = Math.max(0, (finalBox.y - padY) * img.naturalHeight);
      const sw = Math.min(
        img.naturalWidth - sx,
        (finalBox.w + padX * 2) * img.naturalWidth,
      );
      const sh = Math.min(
        img.naturalHeight - sy,
        (finalBox.h + padY * 2) * img.naturalHeight,
      );

      if (sw < 12 || sh < 12) return;

      // Scale gently up if tiny selection so Gemini reads small font sharply
      const targetScale = sw < 600 ? Math.min(2, 900 / sw) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * targetScale);
      canvas.height = Math.round(sh * targetScale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      const croppedUrl = canvas.toDataURL('image/jpeg', 0.9);
      onCropSelected(pageNumber, croppedUrl);
    } catch {
      // Ignore crop errors cleanly
    }
  };

  return (
    <div
      ref={layerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={(e) => e.stopPropagation()}
      className="absolute inset-0 z-30 cursor-crosshair touch-none bg-[var(--accent)]/[0.04]"
      aria-label={`Drag to select text lines on page ${pageNumber}`}
    >
      {box && box.w > 0 && box.h > 0 && (
        <div
          className="absolute border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/15 rounded-xs pointer-events-none"
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          }}
        />
      )}
    </div>
  );
};
