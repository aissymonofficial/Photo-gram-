import React, { useEffect, useRef, useState } from 'react';
import { X, Check, RotateCw, RotateCcw, ZoomIn, Sliders } from 'lucide-react';

export type CropAspectRatio = '1:1' | '4:5' | '16:9';

export interface EditedImageResult {
  file: File;
  previewUrl: string;
  filter: string;
  aspectRatio: CropAspectRatio;
}

const IMAGE_FILTERS = [
  { name: 'Normal', css: 'none' },
  { name: 'Clarendon', css: 'contrast(1.18) saturate(1.28)' },
  { name: 'Moon', css: 'grayscale(1) contrast(1.12) brightness(1.06)' },
  { name: 'Warm', css: 'sepia(0.25) saturate(1.22) brightness(1.04)' },
  { name: 'Drama', css: 'contrast(1.32) saturate(1.1) brightness(0.95)' },
];

interface ImageEditorModalProps {
  isOpen: boolean;
  file: File | null;
  onClose: () => void;
  onApply: (result: EditedImageResult) => void;
  circularMask?: boolean;
  defaultAspectRatio?: CropAspectRatio;
  lockAspectRatio?: boolean;
  initialFilter?: string;
}

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  isOpen,
  file,
  onClose,
  onApply,
  circularMask = false,
  defaultAspectRatio = '1:1',
  lockAspectRatio = false,
  initialFilter = 'none',
}) => {
  const [imgSrc, setImgSrc] = useState<string>('');
  const [rotation, setRotation] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>(defaultAspectRatio);
  const [selectedFilter, setSelectedFilter] = useState<string>(initialFilter);
  const [isApplying, setIsApplying] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    if (!isOpen || !file) return;
    const objUrl = URL.createObjectURL(file);
    setImgSrc(objUrl);
    setRotation(0);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setAspectRatio(defaultAspectRatio);
    setSelectedFilter(initialFilter || 'none');
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [isOpen, file, defaultAspectRatio, initialFilter]);

  if (!isOpen || !file) return null;

  const viewportDimensions =
    aspectRatio === '1:1'
      ? { w: 280, h: 280, outW: 1080, outH: 1080 }
      : aspectRatio === '4:5'
      ? { w: 260, h: 325, outW: 1080, outH: 1350 }
      : { w: 320, h: 180, outW: 1280, outH: 720 };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: panX,
      origY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPanX(Math.max(-160, Math.min(160, dragRef.current.origX + dx)));
    setPanY(Math.max(-160, Math.min(160, dragRef.current.origY + dy)));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleReset = () => {
    setRotation(0);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setSelectedFilter('none');
  };

  const handleExport = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !imgEl.naturalWidth) return;
    setIsApplying(true);

    try {
      const { w: viewW, h: viewH, outW, outH } = viewportDimensions;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, outW, outH);

      const scaleFactorX = outW / viewW;
      const scaleFactorY = outH / viewH;

      // Match CSS object-contain base scale inside viewport
      const rad = (rotation * Math.PI) / 180;
      const rotatedSwapped = rotation % 180 !== 0;
      const effW = rotatedSwapped ? imgEl.naturalHeight : imgEl.naturalWidth;
      const effH = rotatedSwapped ? imgEl.naturalWidth : imgEl.naturalHeight;
      const coverScale = Math.max(viewW / effW, viewH / effH);

      ctx.save();
      ctx.filter = selectedFilter !== 'none' ? selectedFilter : 'none';
      ctx.translate(outW / 2 + panX * scaleFactorX, outH / 2 + panY * scaleFactorY);
      ctx.rotate(rad);
      const drawW = imgEl.naturalWidth * coverScale * zoom * scaleFactorX;
      const drawH = imgEl.naturalHeight * coverScale * zoom * scaleFactorY;
      ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mime, 0.92)
      );
      if (!blob) return;

      const ext = mime === 'image/png' ? 'png' : 'jpg';
      const croppedFile = new File([blob], `edited_${Date.now()}.${ext}`, { type: mime });
      const previewUrl = URL.createObjectURL(croppedFile);

      onApply({
        file: croppedFile,
        previewUrl,
        filter: selectedFilter,
        aspectRatio,
      });
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[135] bg-black/95 flex flex-col justify-between max-w-[430px] mx-auto text-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
        <button onClick={onClose} className="p-1.5 text-neutral-300 hover:text-white">
          <X size={20} />
        </button>
        <span className="text-xs font-bold tracking-wide">ছবি এডিট ও ক্রপ করুন</span>
        <button
          onClick={handleExport}
          disabled={isApplying}
          className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center space-x-1 disabled:opacity-50"
        >
          <Check size={14} />
          <span>{isApplying ? 'প্রসেস...' : 'প্রয়োগ'}</span>
        </button>
      </div>

      {/* Crop Canvas Preview */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 overflow-hidden select-none">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          style={{ width: viewportDimensions.w, height: viewportDimensions.h }}
          className={`relative overflow-hidden bg-neutral-900 border-2 border-white/80 shadow-2xl cursor-grab active:cursor-grabbing touch-none ${
            circularMask ? 'rounded-full' : 'rounded-xl'
          }`}
        >
          {imgSrc && (
            <img
              ref={imgRef}
              src={imgSrc}
              alt="Crop target"
              draggable={false}
              style={{
                filter: selectedFilter !== 'none' ? selectedFilter : undefined,
                transform: `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`,
              }}
              className="w-full h-full object-cover pointer-events-none transition-transform duration-75"
            />
          )}
          {/* Subtle grid lines */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-25">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="border border-white/40" />
            ))}
          </div>
        </div>
        <p className="mt-2 text-[10px] text-neutral-400">সরাতে ছবিটি টেনে ধরুন • জুম ও রোটেট নিচে</p>
      </div>

      {/* Controls */}
      <div className="px-4 py-4 bg-neutral-900/95 border-t border-neutral-800 space-y-3">
        {/* Aspect Ratio + Rotate + Reset */}
        <div className="flex items-center justify-between gap-2">
          {!lockAspectRatio ? (
            <div className="flex items-center space-x-1.5">
              {(['1:1', '4:5', '16:9'] as CropAspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    aspectRatio === ratio
                      ? 'bg-sky-500 border-sky-500 text-white'
                      : 'bg-neutral-800 border-neutral-700 text-neutral-300'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11px] font-semibold text-neutral-400">অনুপাত: {aspectRatio}</span>
          )}

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold flex items-center space-x-1"
            >
              <RotateCw size={13} />
              <span>ঘোরান</span>
            </button>
            <button
              onClick={handleReset}
              className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold flex items-center space-x-1"
            >
              <RotateCcw size={13} />
              <span>রিসেট</span>
            </button>
          </div>
        </div>

        {/* Zoom Slider */}
        <div className="flex items-center space-x-3">
          <ZoomIn size={15} className="text-neutral-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-sky-500 h-1.5"
          />
          <span className="text-[11px] font-mono text-neutral-300 w-10 text-right">{zoom.toFixed(1)}x</span>
        </div>

        {/* Filters */}
        <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-1">
          <Sliders size={14} className="text-neutral-400 shrink-0 mr-1" />
          {IMAGE_FILTERS.map((f) => (
            <button
              key={f.name}
              onClick={() => setSelectedFilter(f.css)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 border ${
                selectedFilter === f.css
                  ? 'bg-white text-black border-white'
                  : 'bg-neutral-800 text-neutral-300 border-neutral-700'
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
