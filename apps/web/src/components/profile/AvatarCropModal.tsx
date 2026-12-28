'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Maximize2, Minimize2, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassModal } from '@/components/ui/Surface';
import { useI18n } from '@/lib/i18n-context';

interface AvatarCropModalProps {
  open: boolean;
  imageSrc: string | null;
  busy?: boolean;
  onClose: () => void;
  onApply: (croppedDataUrl: string) => Promise<void> | void;
}

const STAGE_SIZE = 312; // Spacious square stage in px so original aspect ratio is clearly visible
const CROP_DIAMETER = 240; // Circular crop viewport diameter in px
const OUTPUT_SIZE = 320; // Crisp high-DPI circular avatar output (320x320)
const MAX_ZOOM = 3.5;

export function AvatarCropModal({
  open,
  imageSrc,
  busy = false,
  onClose,
  onApply,
}: AvatarCropModalProps) {
  const { t } = useI18n();

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Reliably read naturalWidth/naturalHeight for data URLs, blob URLs & cached images
  // without racing against React effect order (fixes forced 1:1 stretch & disabled Save button).
  useEffect(() => {
    if (!open || !imageSrc) {
      setNaturalSize(null);
      return;
    }

    let cancelled = false;
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    const probe = new Image();
    probe.onload = () => {
      if (cancelled) return;
      if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setNaturalSize({ w: probe.naturalWidth, h: probe.naturalHeight });
      }
    };
    probe.src = imageSrc;

    // Immediate sync path if browser already decoded synchronously
    if (probe.complete && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
      setNaturalSize({ w: probe.naturalWidth, h: probe.naturalHeight });
    }

    return () => {
      cancelled = true;
    };
  }, [open, imageSrc]);

  // Base scale at zoom = 1 fits the image cleanly INSIDE the stage at its EXACT original aspect ratio
  // (or covers the circle at coverZoom). Users can freely zoom out to full original frame or zoom in to crop!
  const { fitScale, coverZoom, minZoom } = useMemo(() => {
    if (!naturalSize) {
      return { fitScale: 1, coverZoom: 1, minZoom: 1 };
    }
    const maxDim = Math.max(naturalSize.w, naturalSize.h);
    const minDim = Math.min(naturalSize.w, naturalSize.h);
    // Cover scale fills the crop circle cleanly without stretching
    const coverScale = CROP_DIAMETER / minDim;
    // Contain scale shows the entire original uncropped image inside the crop circle
    const containScale = CROP_DIAMETER / maxDim;
    const minZ = Math.max(0.4, Math.round((containScale / coverScale) * 100) / 100);
    return {
      fitScale: coverScale,
      coverZoom: 1,
      minZoom: minZ,
    };
  }, [naturalSize]);

  const effectiveScale = fitScale * zoom;

  const clampOffset = useCallback(
    (x: number, y: number, z: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scale = fitScale * z;
      const dispW = naturalSize.w * scale;
      const dispH = naturalSize.h * scale;
      // Allow panning across the image while keeping the image anchored over the crop circle
      const maxX = Math.max(0, Math.abs(dispW - CROP_DIAMETER) / 2);
      const maxY = Math.max(0, Math.abs(dispH - CROP_DIAMETER) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [naturalSize, fitScale],
  );

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clampedZ = Math.min(MAX_ZOOM, Math.max(minZoom, Math.round(nextZoom * 100) / 100));
      setZoom(clampedZ);
      setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
    },
    [clampOffset, minZoom],
  );

  // Non-passive wheel listener for smooth mouse-wheel zoom without page scroll
  useEffect(() => {
    const el = stageRef.current;
    if (!open || !el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.12 : -0.12;
      handleZoomChange(zoom + step);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open, zoom, handleZoomChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(coverZoom);
    setOffset({ x: 0, y: 0 });
  };

  const handleFitOriginal = () => {
    setZoom(minZoom);
    setOffset({ x: 0, y: 0 });
  };

  const handleExportCrop = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Circular clip on output canvas for crisp circular avatar
    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Neutral dark backdrop only visible if user intentionally zooms out to Fit Original
    ctx.fillStyle = '#0D1520';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    const ratio = OUTPUT_SIZE / CROP_DIAMETER;
    const drawW = naturalSize.w * effectiveScale * ratio;
    const drawH = naturalSize.h * effectiveScale * ratio;
    const drawX = OUTPUT_SIZE / 2 - drawW / 2 + offset.x * ratio;
    const drawY = OUTPUT_SIZE / 2 - drawH / 2 + offset.y * ratio;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Explicitly preserve original aspect ratio (drawW / drawH === naturalSize.w / naturalSize.h)
    ctx.drawImage(img, 0, 0, naturalSize.w, naturalSize.h, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Prefer compact WebP (~20-40 KB), fall back to JPEG if unsupported
    let dataUrl = canvas.toDataURL('image/webp', 0.88);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    }
    await onApply(dataUrl);
  };

  const dispW = naturalSize ? naturalSize.w * effectiveScale : 0;
  const dispH = naturalSize ? naturalSize.h * effectiveScale : 0;

  return (
    <GlassModal
      open={open && Boolean(imageSrc)}
      onClose={() => !busy && onClose()}
      maxWidthClass="max-w-md"
      title="Crop & Adjust Profile Photo"
      subtitle={t(
        'Foto dipertahankan pada rasio asli (tanpa stretch). Geser posisi & atur zoom sesuai keinginan.',
        'Original aspect ratio is strictly preserved. Drag to reposition & zoom to frame cleanly.',
      )}
    >
      <div className="space-y-4">
        {/* Interactive Circular Crop Stage */}
        <div className="flex flex-col items-center">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
            className={`relative select-none overflow-hidden rounded-panel border border-mc-border-strong bg-[#0D1520] touch-none ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {!naturalSize && (
              <div className="flex h-full w-full items-center justify-center text-white/75">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              </div>
            )}

            {imageSrc && naturalSize && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  width: `${dispW}px`,
                  height: `${dispH}px`,
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                }}
                className="pointer-events-none absolute left-1/2 top-1/2"
              />
            )}

            {/* Circular Cutout Overlay Mask */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                style={{
                  width: CROP_DIAMETER,
                  height: CROP_DIAMETER,
                  boxShadow: '0 0 0 9999px rgba(13, 21, 32, 0.64)',
                }}
                className="relative rounded-full ring-2 ring-white/90"
              >
                {dragging && (
                  <>
                    <div className="absolute inset-x-0 top-1/2 h-px bg-white/35" />
                    <div className="absolute inset-y-0 left-1/2 w-px bg-white/35" />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-mc-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {t('Seret untuk geser · Scroll / slider untuk Zoom', 'Drag to pan · Scroll or slider to Zoom')}
              </span>
            </span>
            {naturalSize && (
              <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-mc-text tabular-nums">
                {naturalSize.w}×{naturalSize.h} px (Original)
              </span>
            )}
          </div>
        </div>

        {/* Zoom Controls: Fit Original, Cover Fill, Zoom Out, Slider, Zoom In, Reset */}
        <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-mc-text">
              {t('Perbesaran (Zoom)', 'Zoom Level')}
            </span>
            <div className="flex items-center gap-1.5">
              {minZoom < 0.98 && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleFitOriginal}
                    className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[10.5px] font-bold transition ${
                      Math.abs(zoom - minZoom) < 0.03
                        ? 'border-mc-accent bg-mc-accent-soft text-mc-accent'
                        : 'border-mc-border-strong bg-mc-surface text-mc-text-secondary hover:text-mc-text'
                    }`}
                  >
                    <Minimize2 className="h-3 w-3" aria-hidden="true" />
                    <span>{t('Utuh (Fit)', 'Fit Full')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReset}
                    className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[10.5px] font-bold transition ${
                      Math.abs(zoom - coverZoom) < 0.03
                        ? 'border-mc-accent bg-mc-accent-soft text-mc-accent'
                        : 'border-mc-border-strong bg-mc-surface text-mc-text-secondary hover:text-mc-text'
                    }`}
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>{t('Isi Lingkaran', 'Fill Circle')}</span>
                  </button>
                </>
              )}
              <span className="font-mono font-bold text-mc-accent tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              disabled={zoom <= minZoom || busy}
              aria-label="Zoom out"
              title={t('Perkecil (Zoom Out)', 'Zoom Out')}
              className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl disabled:opacity-40"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>

            <input
              type="range"
              min={minZoom}
              max={MAX_ZOOM}
              step={0.02}
              value={zoom}
              disabled={busy || !naturalSize}
              aria-label="Zoom slider"
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="h-2 flex-1 cursor-pointer accent-[var(--mc-accent)]"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              disabled={zoom >= MAX_ZOOM || busy}
              aria-label="Zoom in"
              title={t('Perbesar (Zoom In)', 'Zoom In')}
              className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl disabled:opacity-40"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={busy}
              aria-label="Reset crop"
              title={t('Reset posisi & zoom', 'Reset position & zoom')}
              className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-mc-text-secondary hover:text-mc-text"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 border-t border-mc-border pt-3">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            {t('Batal', 'Cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!naturalSize || busy}
            onClick={() => void handleExportCrop()}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{t('Simpan Foto Profil', 'Apply Profile Photo')}</span>
          </Button>
        </div>
      </div>
    </GlassModal>
  );
}
