import React, { useEffect, useRef, useState } from 'react';
import { Scissors, Image as ImageIcon, Play, Pause, Volume2, VolumeX, Check } from 'lucide-react';
import { captureVideoFrameAt, generateVideoFrameStrip } from '../../utils/telegramMedia';

interface VideoEditorPanelProps {
  file: File;
  previewUrl: string;
  duration: number;
  trimStart: number;
  trimEnd: number;
  trimModified?: boolean;
  coverPreviewUrl?: string;
  filterClass?: string;
  overlayText?: string;
  activeSubTool?: 'cover' | 'trim' | 'all';
  darkSurface?: boolean;
  hidePreviewPlayer?: boolean;
  externalAudioPreviewUrl?: string;
  muteOriginalAudio?: boolean;
  onChangeTrim: (start: number, end: number) => void;
  onTrimModified?: () => void;
  onChangeCover: (coverFile: File, coverPreviewUrl: string) => void;
}

export const VideoEditorPanel: React.FC<VideoEditorPanelProps> = ({
  file,
  previewUrl,
  duration,
  trimStart,
  trimEnd,
  trimModified = true,
  coverPreviewUrl,
  filterClass = '',
  overlayText,
  activeSubTool = 'all',
  darkSurface = false,
  hidePreviewPlayer = false,
  externalAudioPreviewUrl,
  muteOriginalAudio = false,
  onChangeTrim,
  onTrimModified,
  onChangeCover,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const extAudioRef = useRef<HTMLAudioElement>(null);
  const coverPickerRef = useRef<HTMLInputElement>(null);
  const scrubTimerRef = useRef<number | null>(null);

  const [detectedDuration, setDetectedDuration] = useState<number>(duration);
  useEffect(() => {
    setDetectedDuration(duration);
  }, [duration, file]);

  const safeDuration = Math.max(
    1,
    Number.isFinite(detectedDuration) && detectedDuration > 0 && detectedDuration < 86400
      ? detectedDuration
      : 15
  );

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [frames, setFrames] = useState<{ time: number; previewUrl: string }[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [coverTime, setCoverTime] = useState<number>(0);

  useEffect(() => {
    let active = true;
    setCoverTime(0);
    generateVideoFrameStrip(file, 7, safeDuration).then((strip) => {
      if (active) setFrames(strip);
    });
    return () => {
      active = false;
      if (scrubTimerRef.current) {
        window.clearTimeout(scrubTimerRef.current);
      }
    };
  }, [file, safeDuration]);

  useEffect(() => {
    const a = extAudioRef.current;
    if (!a || !externalAudioPreviewUrl) return;
    if (isPlaying && !isMuted) {
      a.muted = false;
      a.play().catch(() => {});
    } else if (isPlaying && isMuted) {
      a.muted = true;
      a.play().catch(() => {});
    } else {
      a.pause();
    }
  }, [isPlaying, isMuted, externalAudioPreviewUrl]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!trimModified && trimStart <= 0.25) return;
    if (v.currentTime < trimStart) {
      v.currentTime = trimStart;
    } else if (trimEnd > trimStart && v.currentTime >= trimEnd) {
      v.currentTime = trimStart;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handlePickFrameTime = async (timeSec: number) => {
    const clamped = Math.max(0, Math.min(safeDuration, timeSec));
    setCoverTime(clamped);
    setIsCapturing(true);
    try {
      if (videoRef.current) {
        videoRef.current.pause();
        setIsPlaying(false);
        videoRef.current.currentTime = clamped;
      }
      const coverFile = await captureVideoFrameAt(file, clamped);
      const url = URL.createObjectURL(coverFile);
      onChangeCover(coverFile, url);
    } catch {
      // ignore codec seek quirks
    } finally {
      setIsCapturing(false);
    }
  };

  const handleScrubCover = (rawVal: number) => {
    const clamped = Math.max(0, Math.min(safeDuration, rawVal));
    setCoverTime(clamped);
    if (videoRef.current) {
      if (!videoRef.current.paused) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
      try {
        videoRef.current.currentTime = clamped;
      } catch {}
    }
    if (scrubTimerRef.current) {
      window.clearTimeout(scrubTimerRef.current);
    }
    scrubTimerRef.current = window.setTimeout(() => {
      handlePickFrameTime(clamped);
    }, 110);
  };

  const handleCustomCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const url = URL.createObjectURL(f);
    onChangeCover(f, url);
  };

  const formatSec = (s: number) => {
    const finite = Number.isFinite(s) && s >= 0 ? s : 0;
    const m = Math.floor(finite / 60);
    const rem = Math.floor(finite % 60);
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  const effectiveEnd =
    Number.isFinite(trimEnd) && trimEnd > 0
      ? trimModified
        ? Math.min(safeDuration, trimEnd)
        : safeDuration
      : safeDuration;
  const scrubPercent = Math.min(100, Math.max(0, (coverTime / safeDuration) * 100));

  const cardSurface = darkSurface
    ? 'bg-neutral-900 border-neutral-800 text-white'
    : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white';

  const effectiveVideoMuted =
    isMuted || (Boolean(externalAudioPreviewUrl) && muteOriginalAudio);

  return (
    <div className="space-y-3">
      {externalAudioPreviewUrl && (
        <audio
          ref={extAudioRef}
          src={externalAudioPreviewUrl}
          loop
          muted={isMuted}
          preload="auto"
          className="hidden"
        />
      )}

      {/* Video Preview Player */}
      {!hidePreviewPlayer && previewUrl && (
        <div className="relative w-full aspect-[4/5] max-h-[300px] bg-black rounded-2xl overflow-hidden flex items-center justify-center border border-neutral-800">
          <video
            ref={videoRef}
            src={previewUrl}
            autoPlay
            loop
            muted={effectiveVideoMuted}
            playsInline
            onLoadedMetadata={() => {
              const d = videoRef.current?.duration;
              if (d && Number.isFinite(d) && d > 0 && d < 86400) {
                setDetectedDuration(d);
              }
            }}
            onTimeUpdate={handleTimeUpdate}
            onClick={togglePlay}
            className={`w-full h-full object-contain cursor-pointer ${filterClass}`}
          />

          {overlayText?.trim() && (
            <div className="pointer-events-none absolute inset-x-4 bottom-14 flex justify-center z-10">
              <div className="px-3.5 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/25 text-white text-xs font-extrabold text-center shadow-lg max-w-[90%] break-words">
                {overlayText}
              </div>
            </div>
          )}

          {coverPreviewUrl && (
            <div className="absolute top-2.5 left-2.5 flex items-center space-x-1.5 bg-black/75 backdrop-blur-md border border-white/20 rounded-xl p-1 pr-2">
              <img
                src={coverPreviewUrl}
                alt="Cover thumb"
                className="w-7 h-9 rounded-lg object-cover"
              />
              <div className="flex flex-col text-left">
                <span className="text-[9px] font-bold text-white flex items-center space-x-0.5">
                  <Check size={9} />
                  <span>কভার</span>
                </span>
                <span className="text-[9px] text-neutral-300 tabular-nums">{formatSec(coverTime)}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={togglePlay}
            className="absolute bottom-3 left-3 p-2.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
            aria-label="Play or Pause"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="absolute bottom-3 right-3 p-2.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
            aria-label="Toggle Mute"
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>
      )}

      {/* Instagram Any-Part Cover Thumbnail Scrubber */}
      {(activeSubTool === 'all' || activeSubTool === 'cover') && (
        <div className={`p-3 rounded-2xl border space-y-2.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="flex items-center space-x-1.5 text-xs font-bold">
                <ImageIcon size={14} />
                <span>থাম্বনেইল / কভার নির্বাচন</span>
              </span>
              <span className="text-[10px] opacity-65">
                স্লাইডার টেনে ভিডিওর যেকোনো অংশ কভার করুন ({formatSec(coverTime)})
              </span>
            </div>

            <div className="flex items-center space-x-1.5 shrink-0">
              {!hidePreviewPlayer && (
                <button
                  type="button"
                  onClick={() =>
                    handlePickFrameTime(videoRef.current?.currentTime ?? coverTime ?? 0.2)
                  }
                  disabled={isCapturing}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold active:scale-95 transition-transform cursor-pointer ${
                    darkSurface
                      ? 'bg-white text-black'
                      : 'bg-neutral-900 dark:bg-white text-white dark:text-black'
                  }`}
                >
                  {isCapturing ? 'প্রসেস...' : 'এই ফ্রেম'}
                </button>
              )}
              <button
                type="button"
                onClick={() => coverPickerRef.current?.click()}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold active:scale-95 transition-transform cursor-pointer ${
                  darkSurface
                    ? 'bg-neutral-800 text-white'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white'
                }`}
              >
                গ্যালারি ছবি
              </button>
              <input
                ref={coverPickerRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleCustomCoverFile}
              />
            </div>
          </div>

          {/* Continuous Frame Filmstrip + Any-Position Range Scrubber */}
          <div className="relative h-16 rounded-xl overflow-hidden border border-neutral-700 bg-neutral-950 flex items-center">
            <div className="absolute inset-0 grid grid-cols-7 gap-0.5 pointer-events-none">
              {frames.length > 0
                ? frames.map((fr, idx) => (
                    fr.previewUrl ? (
                      <img
                        key={idx}
                        src={fr.previewUrl}
                        alt={`Frame ${idx}`}
                        className="w-full h-full object-cover opacity-85"
                      />
                    ) : (
                      <div key={idx} className="w-full h-full bg-neutral-900" />
                    )
                  ))
                : Array.from({ length: 7 }).map((_, idx) => (
                    <div key={idx} className="w-full h-full bg-neutral-800/80 animate-pulse" />
                  ))}
            </div>

            {/* Moving Cover Marker */}
            <div
              className="absolute top-0 bottom-0 w-10 -ml-5 border-2 border-white rounded-lg shadow-[0_0_12px_rgba(0,0,0,0.9)] bg-white/10 pointer-events-none z-10 flex items-end justify-center overflow-hidden"
              style={{ left: `${Math.min(94, Math.max(6, scrubPercent))}%` }}
            >
              {coverPreviewUrl && (
                <img
                  src={coverPreviewUrl}
                  alt="Current cover frame"
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {/* Native Range Input Spanning Entire Filmstrip */}
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.1}
              value={coverTime}
              onChange={(e) => handleScrubCover(Number(e.target.value))}
              aria-label="Select thumbnail from any point of video"
              className="relative z-20 w-full h-full opacity-0 cursor-ew-resize"
            />
          </div>
        </div>
      )}

      {/* Trim Sliders */}
      {(activeSubTool === 'all' || activeSubTool === 'trim') && (
        <div className={`p-3 rounded-2xl border space-y-2 ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center space-x-1.5">
              <Scissors size={14} />
              <span>ভিডিও ট্রিম (Trim)</span>
            </span>
            <span className="text-[11px] font-mono opacity-80">
              {formatSec(trimStart)} - {formatSec(effectiveEnd)} (
              {Math.max(1, Math.round(effectiveEnd - trimStart))}s)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div>
              <label className="block opacity-70 mb-1">শুরু ({formatSec(trimStart)})</label>
              <input
                type="range"
                min={0}
                max={Math.max(0, effectiveEnd - 1)}
                step={0.5}
                value={Math.min(trimStart, Math.max(0, effectiveEnd - 1))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onTrimModified?.();
                  onChangeTrim(val, Math.max(val + 1, effectiveEnd));
                }}
                className={`w-full ${darkSurface ? 'accent-white' : 'accent-neutral-950 dark:accent-white'}`}
              />
            </div>
            <div>
              <label className="block opacity-70 mb-1">শেষ ({formatSec(effectiveEnd)})</label>
              <input
                type="range"
                min={Math.min(safeDuration, trimStart + 1)}
                max={safeDuration}
                step={0.5}
                value={effectiveEnd}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onTrimModified?.();
                  onChangeTrim(Math.min(trimStart, val - 1), val);
                }}
                className={`w-full ${darkSurface ? 'accent-white' : 'accent-neutral-950 dark:accent-white'}`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
