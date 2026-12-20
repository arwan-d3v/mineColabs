'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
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

const STAGE_SIZE = 272; // Visible square stage in px
const CROP_DIAMETER = 228; // Circular viewport diameter in px
const OUTPUT_SIZE = 256; // Final crisp circular avatar output (256x256)
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export function AvatarCropModal({
  open,
  imageSrc,
  busy = false,
  onClose,
  onApply,
}: AvatarCropModalProps) {
  const { t } = useI18n();

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Reset crop state when a new image is loaded
  useEffect(() => {
    if (!open || !imageSrc) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize(null);
  }, [open, imageSrc]);

  // Base cover scale so the shortest side fills CROP_DIAMETER at zoom = 1
  const baseScale = naturalSize
    ? CROP_DIAMETER / Math.min(naturalSize.w, naturalSize.h)
    : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (x: number, y: number, z: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scale = (CROP_DIAMETER / Math.min(naturalSize.w, naturalSize.h)) * z;
      const dispW = naturalSize.w * scale;
      const dispH = naturalSize.h * scale;
      const maxX = Math.max(0, (dispW - CROP_DIAMETER) / 2);
      const maxY = Math.max(0, (dispH - CROP_DIAMETER) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [naturalSize],
  );

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clampedZ = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextZoom * 100) / 100));
      setZoom(clampedZ);
      setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
    },
    [clampOffset],
  );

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

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + step);
  };

  const handleReset = () => {
    setZoom(1);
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

    const ratio = OUTPUT_SIZE / CROP_DIAMETER;
    const drawW = naturalSize.w * effectiveScale * ratio;
    const drawH = naturalSize.h * effectiveScale * ratio;
    const drawX = OUTPUT_SIZE / 2 - drawW / 2 + offset.x * ratio;
    const drawY = OUTPUT_SIZE / 2 - drawH / 2 + offset.y * ratio;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Prefer compact WebP (~15-30 KB), fall back to JPEG if unsupported
    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    await onApply(dataUrl);
  };

  const dispW = naturalSize ? naturalSize.w * effectiveScale : CROP_DIAMETER;
  const dispH = naturalSize ? naturalSize.h * effectiveScale : CROP_DIAMETER;

  return (
    <GlassModal
      open={open && Boolean(imageSrc)}
      onClose={() => !busy && onClose()}
      maxWidthClass="max-w-md"
      title="Crop & Adjust Profile Photo"
      subtitle={t(
        'Geser posisi foto & atur zoom agar wajah pas di dalam lingkaran profil.',
        'Drag to reposition & adjust zoom to frame your face cleanly inside the circle.',
      )}
    >
      <div className="space-y-4">
        {/* Interactive Circular Crop Stage */}
        <div className="flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
            className={`relative select-none overflow-hidden rounded-panel border border-mc-border-strong bg-[#0D1520] touch-none ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {imageSrc && (
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                style={{
                  width: `${dispW}px`,
                  height: `${dispH}px`,
                  maxWidth: 'none',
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
                {/* Subtle alignment crosshairs visible while dragging */}
                {dragging && (
                  <>
                    <div className="absolute inset-x-0 top-1/2 h-px bg-white/35" />
                    <div className="absolute inset-y-0 left-1/2 w-px bg-white/35" />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-mc-text-secondary">
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {t('Seret foto untuk menggeser · Scroll / slider untuk Zoom', 'Drag to pan · Scroll or slider to Zoom')}
            </span>
          </div>
        </div>

        {/* Zoom Controls: Zoom Out (-), Range Slider, Zoom In (+), Reset */}
        <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-mc-text">
              {t('Perbesaran (Zoom)', 'Zoom Level')}
            </span>
            <span className="font-mono font-bold text-mc-accent tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              disabled={zoom <= MIN_ZOOM || busy}
              aria-label="Zoom out"
              title={t('Perkecil (Zoom Out)', 'Zoom Out')}
              className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl disabled:opacity-40"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>

            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.02}
              value={zoom}
              disabled={busy}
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
            onClick={handleExportCrop}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{t('Simpan Foto Profil', 'Apply Profile Photo')}</span>
          </Button>
        </div>
      </div>
    </GlassModal>
  );
}
