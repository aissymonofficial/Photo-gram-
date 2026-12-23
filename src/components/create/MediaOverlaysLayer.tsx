import React, { useRef } from 'react';
import { X } from 'lucide-react';
import {
  MediaDrawStroke,
  MediaStickerOverlay,
  MediaTextOverlay,
} from '../../types';
import { FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { CommentStickerArtwork, getStickerSvgDataUrl } from '../post/CommentExpressions';

interface MediaOverlaysLayerProps {
  textOverlays?: MediaTextOverlay[];
  stickerOverlays?: MediaStickerOverlay[];
  drawStrokes?: MediaDrawStroke[];
  currentTimeSec?: number;
  editable?: boolean;
  selectedId?: string | null;
  onSelectItem?: (id: string | null) => void;
  onMoveText?: (id: string, x: number, y: number) => void;
  onEditText?: (item: MediaTextOverlay) => void;
  onDeleteText?: (id: string) => void;
  onMoveSticker?: (id: string, x: number, y: number) => void;
  onDeleteSticker?: (id: string) => void;
  isDrawingMode?: boolean;
  activeDrawColor?: string;
  activeDrawWidth?: number;
  onAddDrawStroke?: (stroke: MediaDrawStroke) => void;
  onBackgroundTap?: () => void;
}

export const MediaOverlaysLayer: React.FC<MediaOverlaysLayerProps> = ({
  textOverlays = [],
  stickerOverlays = [],
  drawStrokes = [],
  currentTimeSec,
  editable = false,
  selectedId = null,
  onSelectItem,
  onMoveText,
  onEditText,
  onDeleteText,
  onMoveSticker,
  onDeleteSticker,
  isDrawingMode = false,
  activeDrawColor = '#ffffff',
  activeDrawWidth = 1.1,
  onAddDrawStroke,
  onBackgroundTap,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [liveStroke, setLiveStroke] = React.useState<MediaDrawStroke | null>(null);
  const dragStateRef = useRef<{
    kind: 'text' | 'sticker';
    id: string;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const toRelativePct = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 50, y: 50 };
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const renderSvgPath = (points: { x: number; y: number }[]) => {
    if (points.length === 0) return '';
    if (points.length === 1) {
      const p = points[0];
      return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.05).toFixed(2)} ${(p.y + 0.05).toFixed(2)}`;
    }
    return points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
  };

  const allStrokes = liveStroke ? [...drawStrokes, liveStroke] : drawStrokes;

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toRelativePct(e.clientX, e.clientY);
    setLiveStroke({
      id: `stroke_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      color: activeDrawColor,
      width: activeDrawWidth,
      points: [pt],
    });
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingMode || !liveStroke) return;
    e.stopPropagation();
    const pt = toRelativePct(e.clientX, e.clientY);
    setLiveStroke((prev) => {
      if (!prev) return null;
      const last = prev.points[prev.points.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.35) {
        return prev;
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const handleDrawPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingMode || !liveStroke) return;
    e.stopPropagation();
    if (liveStroke.points.length > 0) {
      onAddDrawStroke?.(liveStroke);
    }
    setLiveStroke(null);
  };

  const handleItemPointerDown = (
    e: React.PointerEvent,
    kind: 'text' | 'sticker',
    id: string,
    origX: number,
    origY: number
  ) => {
    if (!editable || isDrawingMode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSelectItem?.(id);
    dragStateRef.current = {
      kind,
      id,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
    };
  };

  const handleItemPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || !editable) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      drag.moved = true;
    }

    const nextX = Math.max(6, Math.min(94, drag.origX + (dxPx / rect.width) * 100));
    const nextY = Math.max(6, Math.min(94, drag.origY + (dyPx / rect.height) * 100));

    if (drag.kind === 'text') {
      onMoveText?.(drag.id, nextX, nextY);
    } else {
      onMoveSticker?.(drag.id, nextX, nextY);
    }
  };

  const handleItemPointerUp = (itemText?: MediaTextOverlay) => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (drag && !drag.moved && drag.kind === 'text' && itemText) {
      onEditText?.(itemText);
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={() => {
        if (editable && !isDrawingMode) {
          if (selectedId) {
            onSelectItem?.(null);
          } else {
            onBackgroundTap?.();
          }
        }
      }}
      className={`absolute inset-0 overflow-hidden z-10 ${
        editable ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Freehand Draw SVG Layer */}
      {allStrokes.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {allStrokes.map((stroke) => (
            <path
              key={stroke.id}
              d={renderSvgPath(stroke.points)}
              fill="none"
              stroke={stroke.color}
              strokeWidth={stroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
      )}

      {/* Active Drawing Capture Surface */}
      {isDrawingMode && (
        <div
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerEnd}
          onPointerCancel={handleDrawPointerEnd}
          className="absolute inset-0 z-30 touch-none cursor-crosshair"
        />
      )}

      {/* Sticker Overlays */}
      {stickerOverlays.map((st) => {
        const isSelected = editable && selectedId === st.id;
        const scale = st.scale || 1;
        return (
          <div
            key={st.id}
            onPointerDown={(e) => handleItemPointerDown(e, 'sticker', st.id, st.x, st.y)}
            onPointerMove={handleItemPointerMove}
            onPointerUp={() => handleItemPointerUp()}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              transform: `translate(-50%, -50%) scale(${scale})`,
            }}
            className={`absolute z-20 touch-none select-none ${
              editable ? 'cursor-grab active:cursor-grabbing pointer-events-auto' : 'pointer-events-none'
            } ${isSelected ? 'ring-2 ring-white rounded-xl p-1 bg-black/20' : ''}`}
          >
            {st.kind === 'badge' ? (
              <div className="px-3 py-1.5 rounded-xl bg-white text-black text-xs font-extrabold shadow-xl flex items-center gap-1.5 whitespace-nowrap">
                <span>{st.content}</span>
                {st.label && <span>{st.label}</span>}
              </div>
            ) : st.kind === 'vector' ? (
              <CommentStickerArtwork id={st.content} size="lg" />
            ) : (
              <span className="text-4xl leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)] block">
                {st.content}
              </span>
            )}

            {isSelected && onDeleteSticker && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSticker(st.id);
                }}
                className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-neutral-950 border border-white text-white flex items-center justify-center shadow cursor-pointer"
                aria-label="Remove sticker"
              >
                <X size={11} />
              </button>
            )}
          </div>
        );
      })}

      {/* Text Overlays (supports timed display startSec..endSec on videos) */}
      {textOverlays
        .filter((item) => {
          if (editable && selectedId === item.id) return true;
          if (currentTimeSec === undefined) return true;
          if (typeof item.startSec === 'number' && currentTimeSec < item.startSec) return false;
          if (typeof item.endSec === 'number' && item.endSec > 0 && currentTimeSec > item.endSec) {
            return false;
          }
          return true;
        })
        .map((item) => {
        const isSelected = editable && selectedId === item.id;
        const scale = item.scale || 1;
        const styleClass =
          item.style === 'solid'
            ? 'bg-white text-black px-3.5 py-1.5 rounded-xl font-extrabold shadow-xl'
            : item.style === 'pill'
            ? 'bg-black/75 backdrop-blur-md border border-white/25 px-3.5 py-1.5 rounded-xl font-extrabold shadow-xl'
            : 'font-black drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] px-2 py-1';

        return (
          <div
            key={item.id}
            onPointerDown={(e) => handleItemPointerDown(e, 'text', item.id, item.x, item.y)}
            onPointerMove={handleItemPointerMove}
            onPointerUp={() => handleItemPointerUp(item)}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              transform: `translate(-50%, -50%) scale(${scale})`,
            }}
            className={`absolute z-20 touch-none select-none max-w-[82%] ${
              editable ? 'cursor-grab active:cursor-grabbing pointer-events-auto' : 'pointer-events-none'
            } ${isSelected ? 'ring-2 ring-white/90 rounded-xl' : ''}`}
          >
            <div
              style={{
                color: item.style === 'solid' && item.color === '#ffffff' ? '#0a0a0a' : item.color,
              }}
              className={`text-sm text-center break-words leading-snug ${styleClass}`}
            >
              {item.text}
            </div>

            {isSelected && onDeleteText && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteText(item.id);
                }}
                className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-neutral-950 border border-white text-white flex items-center justify-center shadow cursor-pointer"
                aria-label="Remove text"
              >
                <X size={11} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export async function bakePhotoEditsToFile(
  file: File,
  opts: {
    filterName?: string;
    enhance?: boolean;
    aspectRatio?: '1:1' | '4:5' | '16:9' | '9:16';
    textOverlays?: MediaTextOverlay[];
    stickerOverlays?: MediaStickerOverlay[];
    drawStrokes?: MediaDrawStroke[];
  }
): Promise<File> {
  const hasFilter = Boolean(opts.filterName && opts.filterName !== 'Normal');
  const hasEnhance = Boolean(opts.enhance);
  const hasTexts = Boolean(opts.textOverlays && opts.textOverlays.length > 0);
  const hasStickers = Boolean(opts.stickerOverlays && opts.stickerOverlays.length > 0);
  const hasStrokes = Boolean(opts.drawStrokes && opts.drawStrokes.length > 0);

  if (!hasFilter && !hasEnhance && !hasTexts && !hasStickers && !hasStrokes) {
    return file;
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objUrl;
    });

    const maxEdge = 1440;
    const natW = img.naturalWidth || 1080;
    const natH = img.naturalHeight || 1080;
    const scale = Math.min(1, maxEdge / Math.max(natW, natH));
    const outW = Math.max(2, Math.round(natW * scale));
    const outH = Math.max(2, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    const baseCss = opts.filterName ? FILTER_CANVAS_CSS[opts.filterName] : undefined;
    const filterParts: string[] = [];
    if (baseCss && baseCss !== 'none') filterParts.push(baseCss);
    if (opts.enhance) filterParts.push('brightness(1.06) contrast(1.08) saturate(1.12)');
    if (filterParts.length > 0) {
      ctx.filter = filterParts.join(' ');
    }
    ctx.drawImage(img, 0, 0, outW, outH);
    ctx.filter = 'none';

    // Draw freehand strokes
    for (const stroke of opts.drawStrokes || []) {
      if (!stroke.points || stroke.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = Math.max(2, (stroke.width / 100) * Math.min(outW, outH) * 1.4);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      stroke.points.forEach((p, idx) => {
        const px = (p.x / 100) * outW;
        const py = (p.y / 100) * outH;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.lineTo((p.x / 100) * outW + 0.5, (p.y / 100) * outH + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw stickers
    const baseFontUnit = Math.max(16, Math.round(Math.min(outW, outH) * 0.045));
    for (const st of opts.stickerOverlays || []) {
      const cx = (st.x / 100) * outW;
      const cy = (st.y / 100) * outH;
      const s = st.scale || 1;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (st.kind === 'badge') {
        const labelText = `${st.content}${st.label ? ` ${st.label}` : ''}`;
        const fSize = Math.round(baseFontUnit * 0.65);
        ctx.font = `700 ${fSize}px sans-serif`;
        const metrics = ctx.measureText(labelText);
        const padX = fSize * 0.8;
        const boxW = metrics.width + padX * 2;
        const boxH = fSize * 2.1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, boxH * 0.35);
        ctx.fill();
        ctx.fillStyle = '#0a0a0a';
        ctx.fillText(labelText, 0, 1);
      } else if (st.kind === 'vector') {
        const svgUrl = getStickerSvgDataUrl(st.content);
        const vecImg = await new Promise<HTMLImageElement | null>((resolve) => {
          const sImg = new Image();
          sImg.onload = () => resolve(sImg);
          sImg.onerror = () => resolve(null);
          sImg.src = svgUrl;
        });
        if (vecImg) {
          const dim = Math.round(baseFontUnit * 3.1);
          ctx.drawImage(vecImg, -dim / 2, -dim / 2, dim, dim);
        }
      } else {
        const emojiSize = Math.round(baseFontUnit * 2.1);
        ctx.font = `${emojiSize}px sans-serif`;
        ctx.fillText(st.content, 0, 0);
      }
      ctx.restore();
    }

    // Draw text overlays
    for (const item of opts.textOverlays || []) {
      const cx = (item.x / 100) * outW;
      const cy = (item.y / 100) * outH;
      const s = item.scale || 1;
      const fSize = Math.round(baseFontUnit * 0.78);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.font = `800 ${fSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const metrics = ctx.measureText(item.text);
      const padX = fSize * 0.85;
      const boxW = Math.min(outW * 0.85, metrics.width + padX * 2);
      const boxH = fSize * 2.05;

      if (item.style === 'solid') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, fSize * 0.65);
        ctx.fill();
        ctx.fillStyle = item.color === '#ffffff' ? '#0a0a0a' : item.color;
      } else if (item.style === 'pill') {
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, fSize * 0.65);
        ctx.fill();
        ctx.fillStyle = item.color || '#ffffff';
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = fSize * 0.4;
        ctx.fillStyle = item.color || '#ffffff';
      }

      ctx.fillText(item.text, 0, 1, outW * 0.82);
      ctx.restore();
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
    );
    if (!blob) return file;
    return new File([blob], `edited_post_${Date.now()}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
