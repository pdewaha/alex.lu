import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Move, RotateCcw, X } from 'lucide-react';
import { useI18n } from '../i18n.jsx';

/**
 * Zero-dependency Drag-to-Center Image Cropper (Mouse + Touch Pointer Events)
 * - Strips EXIF/GPS automatically via Canvas WebP export
 * - shape="circle" -> 400x400 square WebP (profile avatars)
 * - shape="landscape" -> 400x300 4:3 WebP (party photo card thumbnails)
 */
export function ImageCenterModal({
  src,
  shape = 'circle',
  outputWidth = 400,
  outputHeight = 400,
  onCancel,
  onConfirm
}) {
  const { t } = useI18n();
  const imgRef = useRef(null);
  const dragRef = useRef(null);

  const viewW = shape === 'landscape' ? 300 : 260;
  const viewH = shape === 'landscape' ? 225 : 260;

  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const baseScale = natural.w && natural.h ? Math.max(viewW / natural.w, viewH / natural.h) : 1;
  const scale = baseScale * zoom;
  const dispW = natural.w * scale;
  const dispH = natural.h * scale;
  const maxX = Math.max(0, (dispW - viewW) / 2);
  const maxY = Math.max(0, (dispH - viewH) / 2);

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  useEffect(() => {
    setOffset((cur) => ({
      x: clamp(cur.x, -maxX, maxX),
      y: clamp(cur.y, -maxY, maxY)
    }));
  }, [maxX, maxY]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  function handlePointerDown(e) {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y
    };
  }

  function handlePointerMove(e) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset({
      x: clamp(dragRef.current.originX + dx, -maxX, maxX),
      y: clamp(dragRef.current.originY + dy, -maxY, maxY)
    });
  }

  function handlePointerUp(e) {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      dragRef.current = null;
      setDragging(false);
    }
  }

  function handleApply() {
    const img = imgRef.current;
    if (!img || !natural.w || !natural.h) return;
    const visLeft = (dispW - viewW) / 2 - offset.x;
    const visTop = (dispH - viewH) / 2 - offset.y;
    const sx = visLeft / scale;
    const sy = visTop / scale;
    const sw = viewW / scale;
    const sh = viewH / scale;

    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight);
    let outUrl = canvas.toDataURL('image/webp', 0.86);
    if (!outUrl.startsWith('data:image/webp')) {
      outUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    onConfirm?.(outUrl);
  }

  if (!src) return null;

  return createPortal(
    <div className="ax-modal-backdrop ax-crop-backdrop" onClick={onCancel}>
      <div className="ax-modal ax-crop-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ax-modal-head">
          <strong style={{ fontSize: 14.5, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Move size={15} color="#f59e0b" /> {t('crop.title')}
          </strong>
          <button type="button" className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={onCancel}>
            <X size={14} />
          </button>
        </div>

        <div className="ax-crop-body">
          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', textAlign: 'center' }}>
            {t('crop.hint')}
          </div>

          <div
            className={`ax-crop-stage ${dragging ? 'dragging' : ''}`}
            style={{ width: viewW, height: viewH }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <img
              ref={imgRef}
              src={src}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                setNatural({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight
                });
                setOffset({ x: 0, y: 0 });
                setZoom(1);
              }}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: natural.w ? `${dispW}px` : '100%',
                height: natural.h ? `${dispH}px` : '100%',
                maxWidth: 'none',
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                userSelect: 'none',
                pointerEvents: 'none'
              }}
            />

            {/* Guide overlay (circle ring for avatars, subtle rule-of-thirds frame for landscape) */}
            <div
              className={`ax-crop-guide ${shape === 'circle' ? 'circle' : 'rect'}`}
              aria-hidden="true"
            />
          </div>

          <div className="ax-crop-controls">
            <label className="ax-crop-zoom-row">
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                {Math.round(zoom * 100)}%
              </span>
              <input
                type="range"
                min="1"
                max="2"
                step="0.02"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="ax-btn ax-btn-outline ax-btn-sm"
              onClick={() => {
                setOffset({ x: 0, y: 0 });
                setZoom(1);
              }}
              title={t('crop.reset')}
            >
              <RotateCcw size={12} /> {t('crop.reset')}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, width: '100%' }}>
            <button type="button" className="ax-btn ax-btn-outline ax-btn-sm" onClick={onCancel}>
              {t('common.cancel')}
            </button>
            <button type="button" className="ax-btn ax-btn-crimson ax-btn-sm" onClick={handleApply}>
              <Check size={14} /> {t('crop.apply')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
